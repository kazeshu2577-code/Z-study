"""Switch LoRA weights without modifying the saved base checkpoint."""
from pathlib import Path
import torch
from safetensors.torch import load_file

class VoiceAdapter:
    def __init__(self, tts):
        self.net = tts.ema_model.transformer
        self.base = {}
        self.active = None

    @torch.no_grad()
    def select(self, file=None, strength=1.0):
        signature = (str(file),strength) if file else None
        if signature == self.active:
            return
        for key,original in self.base.items():
            self.net.get_submodule(key).weight.copy_(original)
        self.active = None
        if not file:
            return
        weights = load_file(str(file),device='cpu')
        changes = []
        for name,a in weights.items():
            if not name.endswith('.a'): continue
            key=name[:-2]
            if not key.startswith('transformer_blocks.') or not key.endswith(('.attn.to_q','.attn.to_v','.attn.to_out.0')):
                raise ValueError('Invalid adapter layer')
            w=self.net.get_submodule(key).weight
            if key not in self.base: self.base[key]=w.detach().clone()
            b=weights[key+'.b']
            if a.shape!=(8,w.shape[1]) or b.shape!=(w.shape[0],8):
                raise ValueError('Adapter size mismatch')
            delta=b.to(w.device)@a.to(w.device)
            changes.append((w,self.base[key],delta))
        if len(changes)!=48: raise ValueError('Missing adapter layers')
        try:
            for w,base,delta in changes:
                w.copy_(base.float()+delta*strength)
            self.active=signature
        except Exception:
            for w,base,_ in changes: w.copy_(base)
            raise
