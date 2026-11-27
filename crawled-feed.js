import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

const supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const $=id=>document.getElementById(id);
const esc=(s='')=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
let searchTimer=null;

function fmtDate(v){
  if(!v)return '—';
  return new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(v));
}
function fmtNum(v){return new Intl.NumberFormat('en-US').format(Number(v||0));}
function attachmentOf(post){
  const list=Array.isArray(post.attachments)?post.attachments:[];
  const item=list.find(x=>x&&(x.fullUrl||x.url));
  if(!item)return null;
  return {url:item.fullUrl||item.url,alt:item.imageAlt||''};
}
function shortText(text='',limit=150){
  const value=String(text||'').trim();
  if(value.length<=limit)return {short:value,full:value,truncated:false};
  return {short:value.slice(0,limit).trim()+'…',full:value,truncated:true};
}
function postCard(post){
  const media=attachmentOf(post);
  const copy=shortText(post.content);
  const author=post.author_name||'Unknown author';
  const image=media
    ? '<button class="crawled-media" type="button" data-lightbox-src="'+esc(media.url)+'" data-lightbox-alt="'+esc(media.alt)+'"><img src="'+esc(media.url)+'" alt="'+esc(media.alt)+'" loading="lazy" referrerpolicy="no-referrer"></button>'
    : '<div class="crawled-media crawled-media-empty"><span>NO IMAGE</span></div>';
  const authorHtml=post.author_url
    ? '<a class="crawled-author" href="'+esc(post.author_url)+'" target="_blank" rel="noopener">'+esc(author)+'</a>'
    : '<span class="crawled-author">'+esc(author)+'</span>';
  const more=copy.truncated?'<button class="crawled-more" type="button" data-more> Xem thêm</button>':'';
  return '<article class="crawled-card" data-post-id="'+esc(post.id)+'">'+
    image+
    '<div class="crawled-card-body">'+
      '<div class="crawled-card-head"><div>'+authorHtml+'<span class="crawled-group">'+esc(post.group_name||'Unknown group')+'</span></div><time>'+esc(fmtDate(post.post_created_at))+'</time></div>'+
      '<p class="crawled-content" data-short="'+esc(copy.short)+'" data-full="'+esc(copy.full)+'">'+esc(copy.short)+'</p>'+more+
      '<div class="crawled-metrics"><span>💬 '+fmtNum(post.comments_count)+'</span><span>👍 '+fmtNum(post.reactions_count)+'</span>'+(Number(post.shares_count||0)>0?'<span>↗ '+fmtNum(post.shares_count)+'</span>':'')+'</div>'+
      (post.post_url?'<a class="crawled-open" href="'+esc(post.post_url)+'" target="_blank" rel="noopener">Mở bài viết trên Facebook ↗</a>':'')+
    '</div>'+
  '</article>';
}
function sortConfig(){
  const value=$('crawledSort').value;
  if(value==='newest')return ['post_created_at',false];
  if(value==='reactions_desc')return ['reactions_count',false];
  return ['comments_count',false];
}
async function loadGroups(){
  const {data,error}=await supabase.from('crawled_posts').select('group_name').not('group_name','is',null).order('group_name',{ascending:true}).limit(5000);
  if(error)throw error;
  const names=[...new Set((data||[]).map(x=>String(x.group_name||'').trim()).filter(Boolean))];
  const selected=$('crawledGroup').value;
  $('crawledGroup').innerHTML='<option value="">Tất cả group</option>'+names.map(name=>'<option value="'+esc(name)+'">'+esc(name)+'</option>').join('');
  if(names.includes(selected))$('crawledGroup').value=selected;
}
async function loadPosts(){
  $('crawledRefresh').disabled=true;
  $('crawledStatus').textContent='Đang tải…';
  try{
    const min=Math.max(0,Number.parseInt($('crawledMinComments').value||'0',10)||0);
    const group=$('crawledGroup').value;
    const keyword=$('crawledSearch').value.trim();
    const [orderField,ascending]=sortConfig();
    let query=supabase.from('crawled_posts')
      .select('id,facebook_group_id,group_name,post_url,author_name,author_url,content,attachments,reactions_count,comments_count,shares_count,post_created_at,updated_at')
      .gte('comments_count',min)
      .order(orderField,{ascending})
      .limit(500);
    if(group)query=query.eq('group_name',group);
    if(keyword)query=query.ilike('content','%'+keyword.replaceAll('%','\\%').replaceAll('_','\\_')+'%');
    const {data,error}=await query;
    if(error)throw error;
    const rows=data||[];
    $('crawledCount').textContent=fmtNum(rows.length);
    $('crawledGrid').innerHTML=rows.map(postCard).join('');
    $('crawledEmpty').classList.toggle('hidden',rows.length>0);
    $('crawledStatus').textContent='Cập nhật '+new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date());
  }catch(e){
    $('crawledGrid').innerHTML='';
    $('crawledCount').textContent='0';
    $('crawledEmpty').classList.remove('hidden');
    $('crawledStatus').textContent='Không tải được: '+(e.message||e);
  }finally{
    $('crawledRefresh').disabled=false;
  }
}
async function refreshAll(){
  await Promise.all([loadGroups(),loadPosts()]);
}
function openLightbox(src,alt=''){
  $('crawledLightboxImage').src=src;
  $('crawledLightboxImage').alt=alt;
  $('crawledLightboxAlt').textContent=alt;
  const dialog=$('crawledLightbox');
  if(typeof dialog.showModal==='function')dialog.showModal();
}
function closeLightbox(){
  const dialog=$('crawledLightbox');
  if(dialog.open)dialog.close();
  $('crawledLightboxImage').removeAttribute('src');
}

$('crawledGroup').addEventListener('change',loadPosts);
$('crawledMinComments').addEventListener('change',loadPosts);
$('crawledSort').addEventListener('change',loadPosts);
$('crawledRefresh').addEventListener('click',refreshAll);
$('crawledSearch').addEventListener('input',()=>{
  clearTimeout(searchTimer);
  searchTimer=setTimeout(loadPosts,300);
});
$('crawledGrid').addEventListener('click',e=>{
  const media=e.target.closest('[data-lightbox-src]');
  if(media){openLightbox(media.dataset.lightboxSrc,media.dataset.lightboxAlt||'');return;}
  const more=e.target.closest('[data-more]');
  if(!more)return;
  const card=more.closest('.crawled-card');
  const content=card?.querySelector('.crawled-content');
  if(!content)return;
  const expanded=more.dataset.expanded==='1';
  content.textContent=expanded?content.dataset.short:content.dataset.full;
  more.textContent=expanded?' Xem thêm':' Thu gọn';
  more.dataset.expanded=expanded?'0':'1';
});
$('crawledLightboxClose').addEventListener('click',closeLightbox);
$('crawledLightbox').addEventListener('click',e=>{if(e.target===$('crawledLightbox'))closeLightbox();});

refreshAll().catch(e=>{$('crawledStatus').textContent='Không tải được: '+(e.message||e);});
