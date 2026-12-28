"""Run with the Z-study speech runtime Python. Does not read personal audio."""
import os
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'electron'))
os.environ.setdefault("ZS_MOOD",str(Path(os.environ["APPDATA"])/"Z-study-v1.3.0"/"voice-runtime"/"mood-v1"))
from expression import plan, encoder

assert encoder() is not None
for line,first,second in [('我们终于到了。','她兴奋地笑了。','她失落地低下了头。'),('It was all over.', 'She cheered.', 'Tears were rolling down her cheeks.')]:
    a,b=[plan(dict(text=line,before=ctx)) for ctx in [first,second]]
    assert a['mood']=='bright' and b['mood']=='soft'
    assert a['gap']<b['gap'] and a['speed']>b['speed']
assert plan(dict(text='You are safe now.',after='She whispered softly.'))['mood']=='warm'
assert plan(dict(text='This is the important thing.'))['focus']
assert plan(dict(text='你准备好了吗？'))['question']
assert plan(dict(text='Where did it go?'))['wh']
assert plan(dict(text='太好了！',before='她很难过。'))['mood']=='bright'
assert plan(dict(text='The answer is three.',before='他在哭泣。'))['mood']=='soft'
assert plan(dict(text='这次没有成功。'))['mood']=='soft'
print("context tests OK")
