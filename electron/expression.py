"""Local context, emphasis and phrasing for Mandarin and English narration."""
import functools
import os
import re
import sys
import traceback

import numpy as np

MODEL = os.environ.get('ZS_MOOD', os.path.join(os.path.dirname(__file__), 'mood-v1'))

# Compare utterances with brief intent examples. Scores are similarities, not probabilities.
EXAMPLES = {
    'bright': ['We actually did it! What wonderful news!', 'She smiled with excitement and relief.', '太好了，终于成功了！', '听到这个消息，她开心地笑了。'],
    'soft': ['I miss you so much. What a terrible loss.', 'He was sad and spoke quietly through tears.', '她低下头，难过得说不出话。', '很遗憾，这一次我们失败了。'],
    'urgent': ['Look out! We have to leave right now.', 'She shouted a warning in panic.', '危险！快停下，来不及了！', '他焦急地大喊，快跑！'],
    'warm': ["It's okay, take your time. I'm here with you.", 'She spoke gently to reassure him.', '别担心，我们慢慢来。', '她轻声安慰我，一切都会好起来的。'],
    'curious': ['I wonder what could have happened.', 'How does that work? I am curious.', '他好奇地问，这是怎么回事？', '真奇怪，为什么会这样？'],
    'explain': ['This is the main point. Remember the distinction.', 'For example, the formula shows the following result.', '请注意，这一步是解题的关键。', '根据定义，我们可以推导出这个结论。'],
    'neutral': ['It is a normal day.', 'He opened the door and sat down.', '今天是星期一。', '我们先看一下今天的内容。'],
}
LABELS = list(EXAMPLES)
# Relative tempo, pitch offset in semitones, local inflection and inter-sentence gap in ms.
PARAMS = {'bright': (1.055,.45,1.22,195), 'soft': (.91,-.55,.74,375),
          'urgent': (1.08,.32,1.26,155), 'warm': (.94,-.16,.86,285),
          'curious': (.99,.19,1.12,280), 'explain': (.955,-.08,.94,310),
          'neutral': (1.,0.,1.,225)}
CUES = {
    'warm': r"别担心|没关系|不用怕|慢慢来|安慰|轻声|轻柔|don't worry|take your time|it's okay|reassured|whispered softly",
    'urgent': r"快跑|危险[！!]|赶快|急切|小心[！!]|大喊|\b(?:hurry|watch out|look out|shouted|urgent|immediately)\b",
    'soft': r"遗憾|哭泣|泪水|眼泪|低声|难过|哽咽|悲伤|失落|\b(?:unfortunately|grief|tears|sadly|heartbroken|sobbing|disappointed)\b",
    'bright': r"太好了|成功了|终于做到了|太棒了|兴奋|开心|喜悦|高兴|欢呼|\b(?:hooray|thrilled|delighted|congratulations|excitedly|cheered|we did it)\b",
    'explain': r"结论|定义|公式|关键|重点|定理|推导|例如|\b(?:theorem|equation|definition|key point|for example|therefore|formula)\b",
    'curious': r"好奇|疑惑|纳闷|\b(?:curious|wondered|puzzled)\b",
}
NEGATIVE = re.compile(r"并不开心|没有成功|没能成功|不高兴|not (?:happy|excited|pleased)|didn.t (?:win|make it)",re.I)


class Encoder:
    def __init__(self):
        import onnxruntime as ort
        from tokenizers import Tokenizer
        opt=ort.SessionOptions()
        opt.intra_op_num_threads=2
        self.run=ort.InferenceSession(os.path.join(MODEL,'model_quantized.onnx'),opt,providers=['CPUExecutionProvider'])
        self.tok=Tokenizer.from_file(os.path.join(MODEL,'tokenizer.json'))
        self.tok.enable_truncation(max_length=112)
        self.tok.enable_padding(pad_id=1,pad_token='<pad>')
        self.bank=self.encode([s for k in LABELS for s in EXAMPLES[k]])

    def encode(self, texts):
        batch=self.tok.encode_batch(texts)
        ids=np.array([v.ids for v in batch],dtype=np.int64)
        mask=np.array([v.attention_mask for v in batch],dtype=np.int64)
        vec=self.run.run(None,{'input_ids':ids,'attention_mask':mask,'token_type_ids':np.zeros_like(ids)})[0]
        vec=(vec*mask[:,:,None]).sum(axis=1)
        return vec/np.maximum(1e-8,np.linalg.norm(vec,axis=1,keepdims=True))

    def score(self, texts):
        return (self.encode(texts)@self.bank.T).reshape(len(texts),len(LABELS),-1).max(axis=2)


@functools.lru_cache(maxsize=1)
def encoder():
    try:
        return Encoder()
    except Exception:
        traceback.print_exc()
        return None


def direct(s):
    if NEGATIVE.search(s): return 'soft'
    if re.search(r'不再难过|没有危险|并不危险|no longer sad|out of danger',s,re.I): return 'warm'
    return next((k for k,v in CUES.items() if re.search(v,s,re.I)),None)


def classify(text, before='', after=''):
    parts=[text,before[-180:],after[:140]]
    engine=encoder()
    scores=engine.score([v or ' ' for v in parts]) if engine else np.zeros((3,len(LABELS)))
    evidence=[]
    for i,s in enumerate(parts):
        row=scores[i]
        best=int(row.argmax())
        margin=row[best]-np.partition(row,-2)[-2]
        label=direct(s)
        if not label and s and row[best]>.415 and margin>.038:
            label=LABELS[best]
        evidence.append(label)
    here,prev,nxt=evidence
    # Dialogue attributions can be on either side of a quote. Don't carry across a topic change.
    if direct(text):
        return here
    if re.search(r'^(?:然而|不过|但是|但|转眼|instead\b|however\b|but\b)',text.strip(),re.I):
        return here or 'neutral'
    if nxt and re.search(r'^(?:[他她我].{0,8}(?:说|道|问|喊|笑)|(?:he|she|they|I) (?:said|whispered|cried|shouted|cheered|asked))',after,re.I):
        return nxt
    if prev and prev not in ('neutral','explain') and not (here and scores[0].max()>.77) and (len(text)<60 or re.search(r'[:：”"]\s*$',before)):
        return prev
    if here and here!='neutral' and (scores[0].max()>.52 or here=='explain'): return here
    if re.search('[!?！？]',text): return 'curious' if re.search('[?？]',text) else 'bright'
    return 'neutral'

# Estimate stress using spoken syllables rather than bytes. Snap stress to a voiced nucleus.
def weight(s):
    return max(0.01, len(re.findall(r'[\u3400-\u9fff\d]',s)) +
               sum(max(1,len(re.findall('[aeiouy]+',w,re.I))) * 1.12
                   for w in re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)?",s)))

def locate(s,start,end):
    return min(.96,max(.04,(weight(s[:start])+.5*weight(s[start:end]))/weight(s)))


def accents(text):
    focus=[]
    for m in re.finditer(r'「([^」]{1,18})」|“([^”]{1,24})”|(?:而是|尤其是|最重要的是|真正的|只有)([^，。！？]{1,4})|\b(?:but|only|especially|actually)\s+(?:the\s+)?([a-zA-Z-]+)',text,re.I):
        focus.append(locate(text,*m.span(m.lastindex)))
    for m in re.finditer(r'注意|关键|重点|因此|所以|但是|首先|最后|一定|终于|小心|别怕|千万|成功|难过|唯一|\b(?:remember|important|never|always|finally|essential|careful|must|first|last|difference|exactly|critical|really|right now|[A-Z]{2,6})\b',text):
        focus.append(locate(text,*m.span()))
    return focus[:3]


def plan(req):
    text=str(req['text']).strip()
    mood=classify(text,str(req.get('before','')),str(req.get('after','')))
    strength=min(1.35,max(0.,float(req.get('strength',1))))
    rate,shift,dynamics,pause=PARAMS[mood]
    line=text.rstrip(' ”’"）)」')
    wh=bool(re.search(r'为什么|怎么|哪里|多少|什么|谁|哪儿|如何|^(?:why|when|where|what|who|which|how)\b',line,re.I))
    question=line.endswith(('?','？')) or bool(re.search(r'[吗呢][。.]?$',line))
    if question: pause+=55
    if line.endswith(('…','...')): pause+=160
    if line.endswith((',', '，','：',':',';','；')): pause=110
    if req.get('after') and direct(req['after']) not in (None,mood): pause+=55
    return dict(mood=mood, strength=strength, speed=1+(rate-1)*strength,
                shift=shift, dynamics=dynamics, gap=round(210+(pause-210)*strength),
                wh=wh, question=question, focus=accents(text), line=line)


def shape(audio, sr, style, more):
    import parselmouth as pm
    from parselmouth.praat import call
    wave=np.asarray(audio).flatten()
    sound=pm.Sound(wave.astype(float),sampling_frequency=sr)
    pitch=sound.to_pitch(.01,pitch_floor=65,pitch_ceiling=590)
    voiced=pitch.selected_array['frequency']>0
    t=pitch.xs()[voiced]
    f=pitch.selected_array['frequency'][voiced]
    if len(t)<10: return wave
    s=style['line']
    strength=style['strength']
    mood=style['mood']
    x=(t-t[0])/(t[-1]-t[0])
    tail=np.clip(1-(t[-1]-t)/min(.54,(t[-1]-t[0])*.45),0,1)
    semis=style['shift']+.22*np.sin(2*np.pi*x)
    if style['question']:
        semis+=1.05*np.exp(-((x-.2)/.16)**2)-.68*tail if style['wh'] else -.22+2.08*tail**1.5
    elif s.endswith(('!', '！')):
        semis+=.98*np.sin(np.pi*x)-1.08*tail
    elif s.endswith(('…','...')): semis-=1.1*x
    elif s.endswith((',', '，', '：', ':', ';', '；')): semis+=.58*tail
    else: semis-=.84*tail
    gain=np.zeros_like(t)
    for point in style['focus']:
        center=t[np.argmin(abs(x-point))]
        bump=np.exp(-((t-center)/.14)**2)
        semis+=1.05*bump
        gain+=1.65*bump
    if not style['focus'] and mood in ('urgent','bright'):
        gain+=1.15*np.exp(-((x-.24)/.19)**2)
    # Bound all deviations, leave the original contours and formants intact.
    ratio=2**(np.clip(semis*strength*style['dynamics'],-2.1,2.55)/12)
    # Gentle speaker-specific guardrail for cross-language drift. Preserve manual pitch.
    if style.get('range'):
        lo,hi=style['range']
        center=float(np.median(f))
        target=np.clip(center,lo,hi)
        ratio*=np.clip(target/center,.942,1.059)
    manip=call(sound,'To Manipulation',.01,65,590)
    tier=call(manip,'Extract pitch tier')
    call(tier,'Remove points between',0,sound.duration)
    for pos,hz in zip(t,f*ratio): call(tier,'Add point',float(pos),float(hz))
    call([tier,manip],'Replace pitch tier')
    # Use the same source phonemes for each reading. Change speaking rate via a
    # duration tier after synthesis, lengthening stressed syllables locally.
    rate=style['speed']
    stretch=1/rate+np.clip(gain,0,2)*.032*strength
    duration=call('Create DurationTier','speech',0,sound.duration)
    for pos,v in zip(t,stretch):
        call(duration,'Add point',float(pos),float(v))
    call([duration,manip],'Replace duration tier')
    out=call(manip,'Get resynthesis (overlap-add)').values[0]
    t=np.cumsum(np.diff(t,prepend=0)*stretch)
    out=out*10**(np.interp(np.arange(len(out))/sr,t,np.minimum(gain*strength,2.2))/20)
    # Lengthen an existing quiet boundary only. Never cut in the middle of a syllable.
    frame=int(sr*.01)
    rms=np.sqrt(np.mean(out[:len(out)//frame*frame].reshape(-1,frame)**2,axis=1))
    quiet=rms<max(.0003,np.percentile(rms,85)*.065)
    spans=np.where(np.diff(np.r_[False,quiet,False]))[0].reshape(-1,2)
    used=set()
    for mark in reversed(list(re.finditer(r'[,，:：;；…]|(?<!\d)\.(?=\s)',s[:-1]))[:3]):
        target=(t[0]+weight(s[:mark.start()])/weight(s)*(t[-1]-t[0]))*100
        choices=[(abs((a+b)/2-target),a,b) for a,b in spans if a>6 and b<len(rms)-6 and b-a>=5 and a not in used]
        if not choices: continue
        dist,a,b=min(choices)
        if dist>min(28,len(rms)*.13): continue
        used.add(a)
        wanted=style['gap']*(.82 if mark[0] in ':：….' else .55)
        pad=int(min(145,max(0,wanted-10*(b-a)))*sr/1000)
        if pad:
            k=(a+b)*frame//2
            k=k+np.argmin(abs(out[k:k+frame]))
            out=np.insert(out,k,np.zeros(pad))
    if more:
        trailing=len(rms)-1-np.nonzero(~quiet)[0][-1] if (~quiet).any() else 0
        out=np.pad(out,(0,int(sr*max(0,style['gap']-trailing*10)/1000)))
    return out.astype(np.float32)
