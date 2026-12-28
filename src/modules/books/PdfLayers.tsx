import {memo,type MouseEventHandler} from 'react'
import {hexToRgba} from './utils'
import {classNames} from '../../components/ui'
import type {Highlight} from '../../types'
import type {AreaDragState,AreaSelState} from './pdfSupport'

export const HighlightLayer=memo(function HighlightLayer({pageHighlights,activeHl}:{pageHighlights:Highlight[],activeHl:string|null}){
 return (<div className="qj-pdf-hllayer" aria-hidden>
                      {pageHighlights.map((h) =>
                        h.rects && h.rects.length
                          ? h.rects.map((r, i) => (
                              <div
                                key={`${h.id}-${i}`}
                                id={i === 0 ? `qj-hl-${h.id}` : undefined}
                                className={classNames('qj-pdf-hl', activeHl === h.id && 'active')}
                                style={{
                                  left: `${r[0] * 100}%`,
                                  top: `${r[1] * 100}%`,
                                  width: `${r[2] * 100}%`,
                                  height: `${r[3] * 100}%`,
                                  background: hexToRgba(h.color, 0.36),
                                }}
                              />
                            ))
                          : null,
                      )}
                    </div>)
})
export const AreaLayer=memo(function AreaLayer({areaMode,areaDrag,areaSel,handleAreaMouseDown}:{areaMode:boolean,areaDrag:AreaDragState|null,areaSel:AreaSelState|null,handleAreaMouseDown:MouseEventHandler<HTMLDivElement>}){
 return (<>{areaMode && (
                      <div
                        className="qj-pdf-area-layer"
                        onMouseDown={handleAreaMouseDown}
                        title="按住鼠标拖动，框选要翻译、朗读或解释的区域"
                      >
                        <div className="qj-pdf-area-hint">
                          按住鼠标拖动，框选要翻译、朗读或解释的区域（Esc 取消）
                        </div>
                        {areaDrag &&
                          (() => {
                            const ax = Math.min(areaDrag.x1, areaDrag.x2);
                            const ay = Math.min(areaDrag.y1, areaDrag.y2);
                            const aw = Math.abs(areaDrag.x2 - areaDrag.x1);
                            const ah = Math.abs(areaDrag.y2 - areaDrag.y1);
                            return (
                              <div
                                className="qj-pdf-area-box"
                                style={{
                                  left: `${ax * 100}%`,
                                  top: `${ay * 100}%`,
                                  width: `${aw * 100}%`,
                                  height: `${ah * 100}%`,
                                }}
                              />
                            );
                          })()}
                      </div>
                    )}
                    {areaSel && (
                      <div
                        className="qj-pdf-area-box selected"
                        style={{
                          left: `${areaSel.x * 100}%`,
                          top: `${areaSel.y * 100}%`,
                          width: `${areaSel.w * 100}%`,
                          height: `${areaSel.h * 100}%`,
                        }}
                      />
                    )}</>)
})
