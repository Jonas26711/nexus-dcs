/* NEXUS DCS — FILE VAULT v0.1 */
(()=>{
const DB="nexusDcsFileVault", STORE="files";
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:"id"})};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function tx(mode,fn){const db=await openDB();return new Promise((resolve,reject)=>{const t=db.transaction(STORE,mode),s=t.objectStore(STORE);let result;try{result=fn(s)}catch(e){reject(e);return}t.oncomplete=()=>{db.close();resolve(result?.result??result)};t.onerror=()=>{db.close();reject(t.error)}})}
const id=()=>crypto.randomUUID?.()||String(Date.now())+Math.random().toString(16).slice(2);
async function addFile(file){const rec={id:id(),name:file.name,type:file.type||"application/octet-stream",size:file.size,addedAt:new Date().toISOString(),blob:file};await tx("readwrite",s=>s.put(rec));return rec}
async function getFile(fileId){return tx("readonly",s=>s.get(fileId))}
async function listFiles(){const rows=await tx("readonly",s=>s.getAll());return (rows||[]).sort((a,b)=>b.addedAt.localeCompare(a.addedAt))}
async function removeFile(fileId){return tx("readwrite",s=>s.delete(fileId))}
async function updateFile(fileId,blob){const rec=await getFile(fileId);if(!rec)return false;rec.blob=blob;rec.size=blob.size;rec.updatedAt=new Date().toISOString();await tx("readwrite",s=>s.put(rec));return true}
async function updateMissionMetadata(filename,frequencies,sheet){
 if(!window.JSZip)throw Error("JSZip is unavailable.");
 const rows=await listFiles(),rec=rows.find(x=>x.name===filename);
 if(!rec)return false;
 const zip=await JSZip.loadAsync(rec.blob);
 zip.file("NEXUS/frequencies.json",JSON.stringify(frequencies||[],null,2));
 let sheetData=sheet?{...sheet}:null;
 if(sheetData?.mapImageFileId){
   const mapRec=await getFile(sheetData.mapImageFileId);
   if(mapRec?.blob){
     const ext=(mapRec.name.match(/\.[a-z0-9]+$/i)||[".png"])[0].toLowerCase();
     const path="NEXUS/theatre-map"+ext;
     zip.file(path,mapRec.blob);
     sheetData.mapImagePath=path;
   }
 }
 if(sheetData)zip.file("NEXUS/mission-sheet.json",JSON.stringify(sheetData,null,2));
 const blob=await zip.generateAsync({type:"blob",compression:"DEFLATE"});
 await updateFile(rec.id,blob);return true;
}
function mount(){
 const root=document.querySelector(".page-content");if(!root)return;
 root.innerHTML='<section class="page-heading"><div><div class="eyebrow">WORKSPACE STORAGE</div><h1>File Cloud</h1><p>Keep mission files and operation documents ready for reuse.</p></div><div class="date-block"><span class="date-label">STORAGE</span><strong>LOCAL VAULT</strong></div></section><section class="fc-notice"><strong>Private browser storage</strong><span>Files stay in this browser on this device. Shared cloud access will be connected when the NEXUS backend is ready.</span></section><section class="ms-panel fc-upload"><div><span class="ms-kicker">FILE LIBRARY</span><h2>Store files</h2><p class="ms-muted">Add .miz missions, JSON exports, briefings, images and documents.</p></div><label class="ms-upload" for="fcInput">＋ Add files</label><input id="fcInput" type="file" multiple hidden></section><section class="ms-panel"><div class="ms-panel-head"><div><span class="ms-kicker">YOUR FILES</span><h2>Stored documents</h2></div><span id="fcCount">00 FILES</span></div><div id="fcList"><div class="ms-muted">Loading files...</div></div></section>';
 const list=root.querySelector("#fcList"),input=root.querySelector("#fcInput");
 async function render(){try{const files=await listFiles();root.querySelector("#fcCount").textContent=String(files.length).padStart(2,"0")+" FILES";list.innerHTML=files.length?files.map(f=>'<article class="fc-row"><div class="fc-file-icon">'+(f.name.toLowerCase().endsWith(".miz")?"MIZ":"FILE")+'</div><div class="fc-file-info"><strong>'+escapeHTML(f.name)+'</strong><small>'+formatSize(f.size)+' · '+new Date(f.addedAt).toLocaleDateString()+'</small></div><div class="fc-actions">'+(f.name.toLowerCase().endsWith(".miz")?'<button class="ms-secondary" data-use="'+f.id+'">Open in Planner</button>':'')+'<button class="ms-secondary" data-download="'+f.id+'">Download</button><button class="ms-icon danger" data-delete="'+f.id+'">×</button></div></article>').join(""):'<div class="ms-empty"><strong>No files stored</strong><p>Add your first mission file above.</p></div>'}catch(e){list.textContent="Could not load file storage: "+e.message}}
 function escapeHTML(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
 function formatSize(n){return n<1024*1024?(n/1024).toFixed(0)+" KB":(n/1024/1024).toFixed(1)+" MB"}
 input.addEventListener("change",async()=>{for(const f of input.files||[])await addFile(f);input.value="";await render()});
 list.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;const rec=await getFile(b.dataset.use||b.dataset.download||b.dataset.delete);if(!rec)return;if(b.dataset.use){const file=new File([rec.blob],rec.name,{type:rec.type,lastModified:Date.now()});document.querySelector('[data-view="preflight"]')?.click();window.dispatchEvent(new CustomEvent("nexus:file-selected",{detail:{file,fileId:rec.id}}));return}if(b.dataset.download){const url=URL.createObjectURL(rec.blob),a=document.createElement("a");a.href=url;a.download=rec.name;a.click();URL.revokeObjectURL(url);return}if(b.dataset.delete&&confirm("Delete "+rec.name+" from this browser vault?")){await removeFile(rec.id);await render()}});
 render();
}
window.NexusFileCloud={addFile,getFile,listFiles,removeFile,updateFile,updateMissionMetadata,mount};
})();