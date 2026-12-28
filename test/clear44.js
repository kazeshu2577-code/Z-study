(async () => {
  const wait = (n = 350) => new Promise((r) => setTimeout(r, n)),
    el = (s) => document.querySelector(s),
    all = (s) => Array.from(document.querySelectorAll(s)),
    btn = (t) => all('button').find((b) => b.innerText.trim() === t);
  const set = async (e, v) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, v);
    e.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(190);
  };
  const nav = async (k) => {
    el('[data-nav=' + k + ']').click();
    await wait(700);
  };
  const check = (x, msg) => {
    if (!x) throw Error(msg + ' ' + document.body.innerText.slice(-140));
  };

  await nav('mentor');
  all('button')
    .find((x) => x.innerText.includes('资料检索与费曼练习'))
    ?.click();
  await wait(900);
  const status = () => el('.desk4 [role=status]')?.innerText || '';
  check(btn('更新本地索引'), 'index');
  btn('更新本地索引').click();
  for (let i = 0; i < 190 && !status().includes('已更新'); i++) await wait(250);
  const index = status();
  check(index.includes('向量'), 'vectors ' + index);
  await set(el('.desk4 textarea'), '函数在某一点的变化快慢如何表示？');
  btn('先查资料').click();
  for (let i = 0; i < 100 && !status().includes('找到'); i++) await wait(200);
  check(status().includes('本地混合') && el('.desk4').innerText.includes('Physics'), 'semantic ' + status());
  const msg=status()
  btn('清除本地索引').click()
  for(let i=0;i<80&&!el('.desk4').innerText.includes('首次使用请更新书库索引');i++)await wait(100)
  check(el('.desk4').innerText.includes('首次使用请更新书库索引'),'clear status '+status())
  const size=await new Promise((resolve,reject)=>{
    const r=indexedDB.open('local-sources-v4',1)
    r.onsuccess=()=>{const db=r.result,q=db.transaction('pages').objectStore('pages').count();q.onsuccess=()=>{db.close();resolve(q.result)};q.onerror=()=>reject(q.error)}
    r.onerror=()=>reject(r.error)
  })
  check(size===0,'index not empty')
  return [index,msg,size];
})();
