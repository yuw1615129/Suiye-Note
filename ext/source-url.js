// Shared by the service worker and manual source form. Never persist the raw input.
function exportStem(title){
 const stem=Array.from(title.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g,'_')).slice(0,60).join('').replace(/[. ]+$/,'')||'随页笔记'
 return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem)?'_'+stem:stem
}
function publicRoute(u){
 const route=u.pathname.match(/^\/(?:wiki|article|post|news|docs?)(?=\/)/i)
 return route?route[0]+'/':'/'
}
function captureUrl(input,onLimit){
 const u=new URL(input)
 if(!/^https?:$/.test(u.protocol)||u.username||u.password)throw Error('仅允许不带账号的网页链接')
 const wechatArticle=u.hostname==='mp.weixin.qq.com'&&u.pathname==='/s'
 let path=u.pathname,limited=false
 for(let i=0;i<2&&/%[0-9a-f]{2}/i.test(path);i++){
  try{path=decodeURIComponent(path)}
  catch{
   // Keep only public route names before a malformed component, never opaque IDs.
   limited=true;u.pathname=publicRoute(u);break
  }
 }
 if(/%(?![0-9a-f]{2})/i.test(path)){limited=true;u.pathname=publicRoute(u)}
 if(/(?:^|[\/;?&])(?:access[_-]?token|token|api[_-]?key|session(?:id)?|reset(?:-password)?|invite|signature|oauth|password)(?:[=/:;]|$)|[a-z0-9_-]{48,}|[\r\n]/i.test(path))
  throw Error('路径可能含凭据，请改用公开链接')
 if(limited)onLimit?.('path')
 const keep=new URLSearchParams()
 for(const [key,value] of u.searchParams){
  if(/^(?:utm_.*|fbclid|gclid|spm|from|share|share_source|share_medium)$/i.test(key))continue
  if(wechatArticle&&/^(?:chksm|scene|isappinstalled|mpshare|exportkey)$/i.test(key))continue
  const article=/^(?:id|articleId|docId|page)$/i.test(key)&&/^[a-z0-9_-]{1,32}$/i.test(value)
  const post=/^(?:p|aid|article_id|news_id|post|story_id|mid|idx)$/i.test(key)&&/^\d{1,20}$/.test(value)
  const wechat=wechatArticle&&(
   (key==='__biz'&&/^[a-z0-9_-]{1,32}={0,2}$/i.test(value))||
   (key==='sn'&&/^[a-f0-9]{32}$/i.test(value)))
  const video=key==='v'&&/(^|\.)youtube\.com$/i.test(u.hostname)&&/^[a-z0-9_-]{11}$/i.test(value)
  if((article||post||wechat||video)&&u.searchParams.getAll(key).length===1)keep.set(key,value)
  else {limited=true;onLimit?.('query')}
 }
 keep.sort()
 u.search=keep.toString()
 if(wechatArticle&&u.hash==='#wechat_redirect')u.hash=''
 if(u.hash&&!/^#(?:(?:chapter|section|heading|part|sec)[_-]?\d{1,8}|\/(?:article|post|doc)\/[a-z0-9_-]{1,32})$/i.test(u.hash)){
  limited=true;onLimit?.('hash');u.hash=''
 }
 return {url:u.href,limited}
}
function sourceIdentity(input){
 const u=new URL(input)
 if(!u.hash.startsWith('#/'))u.hash=''
 return u.href
}

function sameLocation(expected,actual){
 try{
  const a=captureUrl(expected),b=captureUrl(actual)
  if(a.limited||b.limited)return false
  const left=new URL(a.url),right=new URL(b.url)
  if(left.protocol!==right.protocol){
   if(left.port||right.port)return false
   left.protocol=right.protocol='https:'
  }
  for(const u of [left,right])u.pathname=u.pathname.replace(/\/$/,'')
  return sourceIdentity(left.href)===sourceIdentity(right.href)
 }catch{return false}
}

function canLocate(expected,actual){
 return sameLocation(expected,actual)&&!(new URL(expected).protocol==='https:'&&new URL(actual).protocol==='http:')
}

function parseStoredNote(raw,id){
 try{
  const n=JSON.parse(raw)
  if(n&&n.id===id&&typeof n.title==='string'&&typeof n.body==='string'&&
    (n.clips==null||Array.isArray(n.clips)&&n.clips.every(c=>c&&typeof c==='object')))return n
 }catch{}
 return null
}
// Conservative warning threshold, not a claim about the browser's quota.
let checkedStorageAt=-Infinity,spaceHint=''
function storageWarning(){
 if(performance.now()-checkedStorageAt<5000)return spaceHint
 checkedStorageAt=performance.now()
 let units=0
 for(const k of Object.keys(localStorage))units+=k.length+(localStorage.getItem(k)?.length||0)
 spaceHint=units>=2*1024*1024?' · 本地数据较多，请及时导出备份':''
 return spaceHint
}

// Only match an unmodified quote. A digest is an association hint, not evidence of authenticity.
function anchorHint(url,text){
 let h=2166136261
 for(const c of url+'\n'+text.trim())h=Math.imul(h^c.codePointAt(0),16777619)
 return (h>>>0).toString(16)+':'+text.trim().length
}
function clipAnchor(item){
 if(!item.context||item.source.limited)return {}
 return {anchor:{hint:anchorHint(item.source.url,item.body),before:item.context.before,after:item.context.after}}
}
