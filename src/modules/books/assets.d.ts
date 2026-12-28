/* Vite 资源导入类型声明（?url / ?raw 等），供本模块读取 pdf.js worker 地址 */
declare module '*?url' {
  const src: string;
  export default src;
}
declare module '*?raw' {
  const src: string;
  export default src;
}
