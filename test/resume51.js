(async()=>{
 const q=s=>document.querySelector(s)
 await new Promise(r=>setTimeout(r,850))
 const pane=q('.qj-preview-scroll')?.getBoundingClientRect(),heading=q('#h-167')?.getBoundingClientRect()
 if(!pane||!heading||heading.top<pane.top-2||heading.top>pane.bottom)throw Error('lost anchor '+[heading?.top,pane?.top,pane?.bottom,localStorage.getItem('z51.position')])
 return {screen:'notes',heading:heading.top,offset:q('.qj-preview-scroll').scrollTop}
})()