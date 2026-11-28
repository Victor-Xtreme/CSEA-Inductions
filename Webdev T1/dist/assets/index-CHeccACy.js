(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();var e=Object.freeze({maxFileSizeBytes:52428800,maxFiles:100,signatureBytes:16}),t=Object.freeze([`jpeg`,`png`,`webp`,`gif`]),n={jpeg(e){return e.length>=3&&e[0]===255&&e[1]===216&&e[2]===255},png(e){return[137,80,78,71,13,10,26,10].every((t,n)=>e[n]===t)},gif(e){let t=String.fromCharCode(...e.slice(0,6));return t===`GIF87a`||t===`GIF89a`},webp(e){return String.fromCharCode(...e.slice(0,4))===`RIFF`&&String.fromCharCode(...e.slice(8,12))===`WEBP`}};function r(e){if(e instanceof Uint8Array)return e;if(e instanceof ArrayBuffer)return new Uint8Array(e);if(ArrayBuffer.isView(e))return new Uint8Array(e.buffer,e.byteOffset,e.byteLength);throw TypeError(`Expected a File, Blob, ArrayBuffer, or typed array.`)}function i(e){let t=r(e);return n.jpeg(t)?`jpeg`:n.png(t)?`png`:n.gif(t)?`gif`:n.webp(t)?`webp`:null}async function a(e){if(!(e instanceof Blob))throw TypeError(`Expected a File or Blob.`);return i(await e.slice(0,16).arrayBuffer())}async function o(n,r={}){let{maxSize:i=e.maxFileSizeBytes}=r,o=[];if(!(n instanceof File))return{valid:!1,format:null,errors:[`Invalid file object.`]};if(n.size===0&&o.push(`The file is empty.`),n.size>i&&o.push(`File exceeds the ${c(i)} size limit.`),o.length>0)return{valid:!1,format:null,errors:o};let s;try{s=await a(n)}catch{o.push(`Could not read the file.`)}return s?t.includes(s)||o.push(`The ${s} format is not supported.`):o.push(`Unrecognized or unsupported image format.`),{valid:o.length===0,format:s,errors:o}}function s(t,n,r=e.maxFiles){let i=t+n;return{valid:i<=r,total:i,maxFiles:r,remaining:Math.max(0,r-t),error:i>r?`You can add only ${r} images in total.`:null}}function c(e){return`${(e/1048576).toFixed(0)} MB`}function l(e){return new Promise((t,n)=>{let r=URL.createObjectURL(e),i=new Image;i.decoding=`async`,i.onload=()=>{!i.naturalWidth||!i.naturalHeight?(URL.revokeObjectURL(r),n(Error(`Image has invalid dimensions.`))):t({url:r,width:i.naturalWidth,height:i.naturalHeight})},i.onerror=()=>{URL.revokeObjectURL(r),n(Error(`The browser could not decode this image.`))},i.src=r})}function u(e){e?.url&&URL.revokeObjectURL(e.url)}var d=1,f=class{constructor({onChange:e,onReady:t}={}){this.items=[],this.onChange=e??(()=>{}),this.onReady=t??(()=>{})}getItems(){return[...this.items]}notify(){this.onChange(this.getItems())}async addFiles(e){let t=[...e],n=s(this.items.length,t.length);if(!n.valid)throw Error(n.error);for(let e of t){let t={id:d++,file:e,name:e.name,size:e.size,format:null,status:`validating`,preview:null,error:null,metadata:null,metadataStatus:`not-inspected`};this.items.push(t),this.notify();try{let n=await o(e);if(!this.items.includes(t))continue;if(!n.valid){t.status=`error`,t.error=n.errors.join(` `),this.notify();continue}t.format=n.format,t.status=`previewing`,this.notify();let r=await l(e);if(!this.items.includes(t)){u(r);continue}t.preview=r,t.status=`ready`,this.notify();try{await this.onReady(t)}catch(e){t.metadataStatus=`inspection-error`,t.metadataError=e.message,this.notify()}}catch(e){if(!this.items.includes(t))continue;t.status=`error`,t.error=e.message||`Could not process this image.`,this.notify()}}}remove(e){let t=this.items.findIndex(t=>t.id===e);if(t===-1)return;let[n]=this.items.splice(t,1);u(n.preview),n.preview=null,this.notify()}clear(){for(let e of this.items)u(e.preview),e.preview=null;this.items=[],this.notify()}destroy(){this.clear(),this.onChange=()=>{},this.onReady=()=>{}}};function p(e,t){let n=document.createElement(`article`);n.className=`image-card`;let r=document.createElement(`div`);if(r.className=`image-card-preview`,e.preview){let t=document.createElement(`img`);t.src=e.preview.url,t.alt=`Preview of ${e.name}`,t.loading=`lazy`,r.append(t)}else{let t=document.createElement(`div`);t.className=`preview-placeholder`,t.textContent=e.status===`error`?`Preview unavailable`:`Loading preview…`,r.append(t)}let i=document.createElement(`div`);i.className=`image-card-content`;let a=document.createElement(`div`);a.className=`image-card-heading`;let o=document.createElement(`strong`);o.className=`image-card-name`,o.textContent=e.name;let s=document.createElement(`span`);s.className=`image-status ${e.status}`,s.textContent=e.status,a.append(o,s);let c=document.createElement(`p`);if(c.className=`image-card-details`,c.textContent=e.preview?`${e.format.toUpperCase()} · ${e.preview.width} × ${e.preview.height} · `+m(e.size):e.format?`${e.format.toUpperCase()} · ${m(e.size)}`:m(e.size),i.append(a,c),e.error){let t=document.createElement(`p`);t.className=`image-card-error`,t.textContent=e.error,i.append(t)}let l=document.createElement(`div`);if(l.className=`image-card-footer`,e.status===`ready`){let e=document.createElement(`span`);e.className=`metadata-placeholder`,e.textContent=`Metadata inspection pending`,l.append(e)}let u=document.createElement(`button`);return u.type=`button`,u.className=`remove-file`,u.textContent=`Remove`,u.addEventListener(`click`,()=>t(e.id)),l.append(u),i.append(l),n.append(r,i),n}function m(e){return e<1024?`${e} B`:e<1048576?`${(e/1024).toFixed(1)} KB`:`${(e/1048576).toFixed(2)} MB`}function h(){let e=document.querySelector(`#app`);e.innerHTML=`
    <main class="app-shell">
      <header class="topbar">
        <div class="brand">
          <div class="brand-icon">✦</div>
          <span>CleanFrame</span>
        </div>
        <span class="privacy-label">
          ● Processing stays on your device
        </span>
      </header>

      <section class="hero">
        <p class="eyebrow">PRIVATE BY DESIGN</p>
        <h1>Your images.<br><span>Your privacy.</span></h1>
        <p class="subtitle">
          Remove hidden metadata from your images before sharing them.
          Everything happens locally in your browser.
        </p>
      </section>

      <section class="workspace">
        <nav class="tabs" aria-label="Processing mode">
          <button class="tab active" data-mode="images">
            Images
          </button>
          <button class="tab" data-mode="zip">
            ZIP archive
          </button>
        </nav>

        <div id="images-panel">
          <div class="upload-panel">
            <input
              id="file-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              hidden
            />

            <div id="dropzone" class="dropzone"
              tabindex="0" role="button"
              aria-label="Choose or drop images">

              <div class="upload-icon">↑</div>
              <h2>Drop your images here</h2>
              <p>or <span>browse files</span> from your device</p>
              <small>JPEG, PNG, WebP and GIF · Maximum 50 MB each</small>
            </div>
          </div>

          <section class="queue-section">
            <div class="queue-heading">
              <div>
                <h2>Your images</h2>
                <p id="queue-count">No images selected</p>
              </div>

              <button id="clear-queue" class="clear-button"
                type="button" hidden>
                Clear all
              </button>
            </div>

            <div id="image-list" class="image-grid"></div>
          </section>
        </div>

        <div id="zip-panel" hidden>
          <div class="upload-panel">
            <p>ZIP archive processing will be implemented in a later phase.</p>
          </div>
        </div>
      </section>

      <footer>
        No uploads. No accounts. No tracking.
      </footer>
    </main>
  `;let t=e.querySelector(`#file-input`),n=e.querySelector(`#dropzone`),r=e.querySelector(`#image-list`),i=e.querySelector(`#queue-count`),a=e.querySelector(`#clear-queue`),o=e.querySelector(`#images-panel`),s=e.querySelector(`#zip-panel`);function c(e){r.replaceChildren();for(let t of e)r.append(p(t,e=>l.remove(e)));let t=e.length;i.textContent=t===0?`No images selected`:`${t} image${t===1?``:`s`} selected`,a.hidden=t===0}let l=new f({onChange:c,onReady:async e=>{}});async function u(e){try{await l.addFiles(e)}catch(e){window.alert(e.message)}}return n.addEventListener(`click`,()=>{t.click()}),n.addEventListener(`keydown`,e=>{(e.key===`Enter`||e.key===` `)&&(e.preventDefault(),t.click())}),t.addEventListener(`change`,async()=>{await u(t.files),t.value=``}),n.addEventListener(`dragover`,e=>{e.preventDefault(),n.classList.add(`dragging`)}),n.addEventListener(`dragleave`,()=>{n.classList.remove(`dragging`)}),n.addEventListener(`drop`,async e=>{e.preventDefault(),n.classList.remove(`dragging`),await u(e.dataTransfer.files)}),a.addEventListener(`click`,()=>{l.clear()}),e.querySelectorAll(`.tab`).forEach(t=>{t.addEventListener(`click`,()=>{let n=t.dataset.mode;e.querySelectorAll(`.tab`).forEach(e=>{e.classList.toggle(`active`,e===t)}),o.hidden=n!==`images`,s.hidden=n!==`zip`})}),()=>l.destroy()}document.addEventListener(`DOMContentLoaded`,()=>{h()});