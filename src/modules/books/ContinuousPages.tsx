import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {lastPosition,rememberPosition} from '../../lib/desk51';
import * as pdfjs from 'pdfjs-dist';
import type { Highlight } from '../../types';
type Document = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
type RowProps = {
  doc: Document;
  page: number;
  width: number;
  height: number;
  top: number;
  measure: (p: number, r: number) => void;
  focus: (page: number) => void;
  marks: Highlight[];
};
const Row = memo(function Row({ doc, page, width, height, top, measure, focus, marks }: RowProps) {
  const holder = useRef<HTMLDivElement>(null);
  const [broken, fail] = useState(false);
  useEffect(() => {
    let stopped = false,
      render: ReturnType<Awaited<ReturnType<Document['getPage']>>['render']> | undefined;
    let layer: pdfjs.TextLayer | undefined;
    const element = holder.current!;
    const canvas = document.createElement('canvas'),
      text = document.createElement('div');
    canvas.className = 'qj-pdf-canvas';
    canvas.setAttribute('aria-label', '第 ' + page + ' 页');
    text.className = 'qj-pdf-textlayer textLayer';
    async function draw() {
      const pdfPage = await doc.getPage(page);
      if (stopped) return;
      const base = pdfPage.getViewport({ scale: 1 }),
        view = pdfPage.getViewport({ scale: width / base.width });
      measure(page, base.height / base.width);
      const factor = Math.min(
        window.devicePixelRatio || 1,
        2,
        Math.sqrt(3000000 / (width * view.height)),
        7500 / Math.max(width, view.height),
      );
      canvas.width = Math.max(1, Math.floor(width * factor));
      canvas.height = Math.max(1, Math.floor(view.height * factor));
      canvas.style.width = width + 'px';
      canvas.style.height = view.height + 'px';
      render = pdfPage.render({
        canvas,
        viewport: view,
        transform: [factor, 0, 0, factor, 0, 0],
        background: 'white',
      });
      await render.promise;
      if (stopped) return;
      element.style.setProperty('--total-scale-factor', String(view.scale));
      element.replaceChildren(canvas, text);
      layer = new pdfjs.TextLayer({
        textContentSource: pdfPage.streamTextContent(),
        container: text,
        viewport: view,
      });
      await layer.render().catch(() => {});
    }
    fail(false);
    void draw().catch(() => {
      if (!stopped) fail(true);
    });
    return () => {
      stopped = true;
      render?.cancel();
      layer?.cancel();
      element.replaceChildren();
      canvas.width = canvas.height = 0;
    };
  }, [doc, page, width, measure]);
  return (
    <div
      className="qj-pdf-page"
      data-page43={page}
      style={{ position: 'absolute', width, height, top, left: '50%', transform: 'translateX(-50%)' }}
      onDoubleClick={() => focus(page)}
    >
      <div ref={holder} />
      <div className="qj-pdf-hllayer" aria-hidden>
        {marks
          .filter((h) => Number(h.location) === page)
          .map((h) =>
            h.rects?.map(([x, y, w, v], i) => (
              <div
                className="qj-pdf-hl"
                key={h.id + i}
                style={{
                  left: x * 100 + '%',
                  top: y * 100 + '%',
                  width: w * 100 + '%',
                  height: v * 100 + '%',
                  background: h.color,
                  opacity: 0.35,
                }}
              />
            )),
          )}
      </div>
      {broken && (
        <button className="btn" onClick={() => focus(page)}>
          打开第 {page} 页重试
        </button>
      )}
    </div>
  );
});
export function ContinuousPages({
  place,zoom,doc,
  page,
  scroll,
  width,
  marks,
  onPage,
  focus,
}: {
  place:string;
  zoom:number;
  doc: Document;
  page: number;
  scroll: RefObject<HTMLDivElement | null>;
  width: number;
  marks: Highlight[];
  onPage: (p: number) => void;
  focus: (p: number) => void;
}) {
  const [ratios, change] = useState<Record<number, number>>({});
  const measure = useCallback(
    (p: number, r: number) => change((prev) => (prev[p] === r ? prev : { ...prev, [p]: r })),
    [],
  );
  const offset = useMemo(() => {
    const positions = [0, 18];
    for (let i = 1; i <= doc.numPages; i++)
      positions.push(positions[i] + Math.round(width * (ratios[i] || 1.4142)) + 16);
    return positions;
  }, [ratios, width, doc]);
  const tracked = useRef(0),
    last = useRef<{ offset: number[]; width: number } | null>(null);
  const focusRef = useRef(focus);
  focusRef.current = focus;
  const activate = useCallback((page: number) => focusRef.current(page), []);
  useLayoutEffect(() => {
    const box = scroll.current!;
    const prev = last.current;
    if (tracked.current !== page || !prev) {
      const position=!prev?lastPosition(place):undefined
      box.scrollTop = offset[page] + (position?.continuous&&position.page===page?position.offset*width:-14);
      tracked.current = page;
    } else if (prev.offset !== offset)
      box.scrollTop = offset[page] + ((box.scrollTop - prev.offset[page]) * width) / prev.width;
    last.current = { offset, width };
  }, [page, offset, width, scroll]);
  useEffect(() => {
    const box = scroll.current!;
    let frame = 0;
    let timer=0
    const save=()=>{
       const n=tracked.current
       if(offset[n]!==undefined)rememberPosition(place,{offset:(box.scrollTop-offset[n])/width,page:n,zoom,continuous:true})
    }
    window.addEventListener('pagehide',save)
    const watch = () => {
      window.clearTimeout(timer);timer=window.setTimeout(save,360)
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const at = box.scrollTop + box.clientHeight * 0.35;
        let start = 1,
          end = doc.numPages;
        while (start < end) {
          const mid = Math.ceil((start + end) / 2);
          if (offset[mid] <= at) start = mid;
          else end = mid - 1;
        }
        if (tracked.current !== start) {
          tracked.current = start;
          onPage(start);
        }
      });
    };
    box.addEventListener('scroll', watch, { passive: true });
    return () => {
      window.clearTimeout(timer);window.removeEventListener('pagehide',save);save()
      box.removeEventListener('scroll', watch);
      cancelAnimationFrame(frame);
    };
  }, [offset, onPage, scroll, doc,width,zoom,place]);
  return (
    <div
      style={{
        width: width + 56,
        minWidth: '100%',
        position: 'relative',
        height: offset.at(-1)! + 44,
        overflowAnchor: 'none',
      }}
    >
      {[page - 2, page - 1, page, page + 1, page + 2]
        .filter((p) => p >= 1 && p <= doc.numPages)
        .map((p) => (
          <Row
            key={p}
            doc={doc}
            page={p}
            width={width}
            height={offset[p + 1] - offset[p] - 16}
            top={offset[p]}
            measure={measure}
            marks={marks}
            focus={activate}
          />
        ))}
    </div>
  );
}
