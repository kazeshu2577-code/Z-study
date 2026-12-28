import { Still } from '../companion/Sprite';
import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../state/store';
import './tour51.css'
import {RichText} from '../../components/RichText'
const steps=[
 ['books','从一页教材开始','在「电子书」导入 PDF、EPUB 或文本。我们用一本示例教材，走一遍从阅读到复习的过程。','导入示例教材','概率入门.pdf　·　共 48 页','示例已打开，先读第 6 页。'],
 ['books','让教材只读一次','PDF 里打开「智能预处理」，指定页码或留空处理全书。先读文字层，扫描页再识别。公式多时可以勾选「公式精读」。','处理示例页','第 6–8 页　·　2 页文字，1 页扫描','3 页已就绪。校对只更新对应页。稍后可重跑同一范围补齐语义索引。'],
 ['mentor','从原文提出问题','选中文字或框选扫描页，点「AI 解释」。选择数学笔记或自然语言，核对后再发送。移除材料后，重开草稿也不会附带它。','解释选中句子','怎样计算掷出偶数的概率？','一枚均匀骰子有 6 种等可能结果，其中 3 种是偶数。'],
 ['notes','把公式变成问题','选中回答的一部分，点「保存到…」。可以新建或追加笔记，也能预览挖空卡。先读一遍，再试着遮住答案。','预览挖空卡','把计算结果藏起来，保留推导过程。','正式制卡时可直接编辑正反面，回看教材出处。'],
 ['papers','用一道新题检验','在错题里打开 AI 答疑，保存到「本题反思」。再用变式题验证思路。AI 生成的参考答案也要核对。','换一道题','原题反思　·　先列出等可能的结果。','掷出大于 4 的点数有几种可能？只有 5 和 6，所以有 2 种。'],
 ['home','先做今天最重要的事','今日学习保留你安排的任务。点「今日补弱」可练 5 分钟。同题重新交卷连续两次答对，就会退出补弱。','试一轮巩固','示例建议　·　等可能事件　·　最近有失分','05 ∶ 00　·　实际使用时会跳到关联的卡片或练习。'],
 ['settings','下次从这里接着学','设置顶部可以开启「恢复学习现场」。到「数据与备份」扫描素材、做轻量备份，或用完整包迁移教材和附件。','模拟恢复学习现场','上次打开　·　概率入门，第 6 页','已回到示例页。AI 问答和输入草稿还需单独同意在本机保留问答。'],
 ['review','先回忆，再看答案','在间隔复习里，根据自己的真实记忆评分。点错了可按 Ctrl + Z 撤销。试着答出刚才的问题，再揭晓答案。','揭晓答案','掷一枚均匀骰子，得到偶数的概率是多少？','答案是二分之一。正式复习时，评分会影响下次出现的时间。']
] as const;
type Props = { open: boolean; onDone: () => void; onOpenManual: () => void };
export default function OnboardingDialog(props: Props) {
  return props.open ? <Tour {...props} /> : null;
}
function Tour({ onDone, onOpenManual }: Props) {
  const [i, I] = useState(0),
    [revealed, R] = useState(false),
    [box, B] = useState<DOMRect>();
  const [key, title, tip, action] = steps[i];
  const companion = useApp((s) => s.data.settings.companion?.enabled !== false);
  const ref = useRef<HTMLElement>(null);
  const first = useRef(document.activeElement as HTMLElement|null);
  function move(n: number) {
    I(n);
    R(false);
  }
  function finish() {
    first.current?.focus?.();
    onDone();
  }
  useEffect(() => {
    const el = document.querySelector('[data-nav="' + key + '"]') || (key==='mentor'?document.querySelector('[aria-label="AI 学习助手"]'):key==='review'?document.querySelector('[data-nav="papers"]'):null);
    el?.scrollIntoView({ block: 'nearest' });
    const measure = () => B(el?.getBoundingClientRect());
    measure();
    const timeout = setTimeout(measure, 280);
    window.addEventListener('resize', measure);
    ref.current?.focus();
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('resize', measure);
    };
  }, [key,i]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        finish();
      }
      if (e.key === 'Tab') {
        const btns = [...(ref.current?.querySelectorAll('button') || [])];
        const index = btns.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault();
        btns[(index + (e.shiftKey ? -1 : 1) + btns.length) % btns.length]?.focus();
      }
    }
    window.addEventListener('keydown', keys, true);
    return () => window.removeEventListener('keydown', keys, true);
  }, []);
  const last = i === steps.length-1;
  return createPortal(
    <div
      className="quest30"
      style={{ pointerEvents: 'auto', background: box?.width ? 'transparent' : '#07172788' }}
    >
      {box && !!box.width && (
        <div
          className="spot30"
          style={{ left: box.x - 3, top: box.y - 3, width: box.width + 6, height: box.height + 6 }}
        />
      )}
      <section
        ref={ref}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label="新手任务"
        key={i}
        className="card pad z-stack"
        style={{
          width: 'min(488px,92vw)',
          maxHeight: '92vh', overflowY:'auto',
          left: '50%',
          top: '50%',
          translate: '-50% -50%',
          outline: 0,
        }}
      >
        <div className="row-between">
          <b>
            新手任务　{i + 1} / {steps.length}
          </b>
          <button className="btn sm ghost" onClick={finish}>
            跳过
          </button>
        </div>
        <progress value={i + 1} max={steps.length} />
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {companion && (
            <div style={{ position: 'relative', width: 80, height: 76, flex: 'none' }}>
              <Still index={[3,7,5,4,6,9,2,1][i]} />
            </div>
          )}
          <div>
            <div style={{ color: 'var(--accent)', fontSize: 12, marginBottom: 3 }}>
              {companion ? '大肥鱼陪你入门' : '开始学习'}
            </div>
            <h2 style={{ margin: 0 }}>{title}</h2>
          </div>
        </div>
        <p>{tip}</p>
        <div className="note30" aria-live="polite">
          <div className="scene51" key={i+'-'+revealed}>
            <small>示例练习　/　{String(i+1).padStart(2,'0')}</small>
            <div>{i===2?<mark>{steps[i][4]}</mark>:steps[i][4]}</div>
            {i===3 && <RichText text={revealed?'$P(偶数)=\\\\frac{3}{6}=\\\\boxed{?}$':'$P(偶数)=\\\\frac{3}{6}=\\\\frac12$'}/>}
            {i===1&&revealed&&<div className="strips51"><i/><i/><i/></div>}
            {revealed&&<strong>{steps[i][5]}</strong>}
          </div>
        </div>
        <small>
          {last
            ? '进入书桌后双击大肥鱼看进度，右键可收起，在设置 → 学习陪伴调整。'
            : '演示不联网，也不会写入你的资料。'}
        </small>
        <div className="row-between">
          {i > 0 ? (
            <button className="btn sm ghost" onClick={() => move(i - 1)}>
              上一步
            </button>
          ) : (
            <button
              className="btn sm ghost"
              onClick={() => {
                finish();
                onOpenManual();
              }}
            >
              文字教程
            </button>
          )}
          {last && revealed ? (
            <div className="z-row">
              {['忘记', '模糊', '记得', '轻松'].map((v) => (
                <button key={v} className="btn sm primary" onClick={finish}>
                  {v}
                </button>
              ))}
            </div>
          ) : (
            <button className="btn primary" onClick={() => (revealed?move(i+1):R(true))}>
              {revealed?'下一步':action}
            </button>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
}
