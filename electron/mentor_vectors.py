"""Offline multilingual passage embeddings. The cache holds no prompts or source text."""
import hashlib
import json
import os
import sqlite3
import sys
import traceback

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

model, database = sys.argv[1:3]
options = ort.SessionOptions()
options.intra_op_num_threads = 2
options.inter_op_num_threads = 1
options.enable_cpu_mem_arena = False
session = ort.InferenceSession(os.path.join(model, 'model_quantized.onnx'), options,
                               providers=['CPUExecutionProvider'])
tokenizer = Tokenizer.from_file(os.path.join(model, 'tokenizer.json'))
tokenizer.enable_truncation(max_length=128, stride=16)
tokenizer.no_padding()
db = sqlite3.connect(database, timeout=5)
db.execute("CREATE TABLE IF NOT EXISTS vectors(key BLOB PRIMARY KEY, value BLOB NOT NULL) WITHOUT ROWID")
db.execute("CREATE TEMP TABLE active(key BLOB PRIMARY KEY) WITHOUT ROWID")
last_query = None
question = None

def encode(rows):
    ids = np.asarray([row.ids for row in rows], dtype=np.int64)
    mask = np.asarray([row.attention_mask for row in rows], dtype=np.int64)
    hidden = session.run(None, {'input_ids':ids, 'attention_mask':mask,
                                'token_type_ids':np.zeros_like(ids)})[0]
    pooled = (hidden * mask[:, :, None].astype(np.float32)).sum(axis=1)
    return np.asarray(pooled / np.maximum(1.e-8, np.linalg.norm(pooled, axis=1, keepdims=True)), dtype='<f4')

def compute(text):
    tokens = tokenizer.encode(text)
    chunks = [tokens] + list(tokens.overflowing)
    return np.concatenate([encode([v]) for v in chunks], axis=0)

def handle(req):
    global last_query, question
    if req.get('reset'):
        db.execute("DELETE FROM active")
    query = req.get('query', '')
    if query and last_query != query:
        question = compute(query).T
        last_query = query
    scores, added = [], 0
    with db:
        for text in req.get('texts', []):
            key = hashlib.sha256(('minilm-128-s16-v1:' + text).encode('utf8')).digest()
            if not query:
                db.execute("INSERT OR IGNORE INTO active VALUES(?)", (key,))
            old = db.execute("SELECT value FROM vectors WHERE key=?", (key,)).fetchone()
            if old and not query:
                scores.append(None)
                continue
            if old:
                matrix = np.frombuffer(old[0], dtype='<f4').reshape(-1,384)
            elif req.get('build'):
                matrix = compute(text)
                db.execute("INSERT INTO vectors VALUES(?,?)", (key,matrix.tobytes()))
                added += 1
            else:
                scores.append(None)
                continue
            scores.append(float((matrix @ question).max()) if query else None)
        if req.get('finish') and not query:
            db.execute("DELETE FROM vectors WHERE key NOT IN (SELECT key FROM active)")
    return {'scores':scores, 'added':added}

for line in sys.stdin:
    try:
        result = handle(json.loads(line))
        print(json.dumps(result, allow_nan=False), flush=True)
    except Exception:
        traceback.print_exc(file=sys.stderr)
        print('{"error":"inference"}', flush=True)
