const {chromium}=require('playwright');
const [dir,mode]=process.argv.slice(2);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+dir+'/video.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(1000);
const st=p.locator('#stage');
if(mode==='preview'){const ts=[2.5,5.9,9,12,17.5,21.8,27];for(const t of ts){await p.evaluate(t=>render(t),t);await st.screenshot({path:`${dir}/pv-${t}.png`});}}
else{const fps=30,D=await p.evaluate(()=>DUR);for(let i=0;i<D*fps;i++){await p.evaluate(t=>render(t),i/fps);await st.screenshot({path:`${dir}/frames/f${String(i).padStart(4,'0')}.jpg`,type:'jpeg',quality:92});}}
await b.close();})();
