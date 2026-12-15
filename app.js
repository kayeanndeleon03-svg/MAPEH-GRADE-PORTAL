let db, currentProfile;
let currentGrade = 7, currentTerm = 1, currentStudents = [], currentGrades = [];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function message(text, bad=false) { const el=$('msg'); if(el){el.textContent=text;el.style.color=bad?'#b42318':'#18794e';} }
function setupConnection(){
  $('connect').addEventListener('click',()=>{
    const url=$('url').value.trim(), key=$('key').value.trim();
    if(!url||!key)return message('Ilagay ang Project URL at public anon/publishable key.',true);
    if(!window.supabase?.createClient)return message('Hindi ma-load ang Supabase library. I-refresh ang page.',true);
    try{db=window.supabase.createClient(url,key);localStorage.setItem('mapeh_url',url);localStorage.setItem('mapeh_key',key);$('login').classList.remove('hidden');message('Connected. Mag-sign in gamit ang teacher account.');}
    catch(e){message(e.message,true)}
  });
}
async function init(){
  setupConnection();
  const url=localStorage.getItem('mapeh_url'),key=localStorage.getItem('mapeh_key');
  if(url&&key){$('url').value=url;$('key').value=key;if(window.supabase?.createClient){db=window.supabase.createClient(url,key);$('login').classList.remove('hidden');message('Naka-save ang connection. Mag-sign in.');}}
}
$('signin').addEventListener('click', async()=>{
  if(!db)return message('Pindutin muna ang Connect.',true);
  message('Signing in...');
  const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});
  if(error)return message(error.message,true);
  const q=await db.from('profiles').select('id,role,student_id,full_name,grade_level').eq('id',data.user.id).single();
  if(q.error)return message('Profile error: '+q.error.message,true);
  currentProfile=q.data;$('login').classList.add('hidden');$('dash').classList.remove('hidden');$('welcome').textContent='Welcome, '+(currentProfile.full_name||'User');
  if(currentProfile.role==='teacher')renderTeacher();else renderStudent();
});
$('logout').addEventListener('click',async()=>{if(db)await db.auth.signOut();location.reload()});
function renderTeacher(){
  $('body').innerHTML=`<h3>Teacher Gradebook – Final Grades</h3>
    <p class="note">Ilagay ang final computed grades. Hindi na magko-compute ng raw scores ang portal.</p>
    <div class="toolbar">
      <label>Grade Level<select id="grade"><option value="7">Grade 7</option><option value="8">Grade 8</option></select></label>
      <label>Grading Term<select id="term"><option value="1">Term 1</option><option value="2">Term 2</option><option value="3">Term 3</option></select></label>
      <button id="reload" type="button">Load class list</button>
    </div>
    <div id="classSummary" class="inner">Pumili ng grade level at term.</div>
    <div id="gradeTable"></div>`;
  $('grade').value=String(currentGrade);$('term').value=String(currentTerm);
  $('grade').onchange=()=>{currentGrade=Number($('grade').value);loadClass()};
  $('term').onchange=()=>{currentTerm=Number($('term').value);loadClass()};
  $('reload').onclick=loadClass;
  loadClass();
}
async function loadClass(){
  currentGrade=Number($('grade').value);currentTerm=Number($('term').value);
  $('gradeTable').innerHTML='<p>Loading class list...</p>';
  const [studentsResult,gradesResult]=await Promise.all([
    db.from('students').select('id,full_name,grade_level').eq('grade_level',currentGrade).order('full_name'),
    db.from('historical_grades').select('student_id,term,music_arts,pe_health,mapeh_grade').eq('term',currentTerm)
  ]);
  if(studentsResult.error||gradesResult.error){$('gradeTable').textContent=(studentsResult.error||gradesResult.error).message;return;}
  currentStudents=studentsResult.data||[];currentGrades=gradesResult.data||[];
  const gradeMap=new Map(currentGrades.map(g=>[g.student_id,g]));
  $('classSummary').innerHTML=`<b>Grade ${currentGrade} · Term ${currentTerm}</b><br>${currentStudents.length} students · Final grades only`;
  let html=`<div class="tablewrap"><table><thead><tr><th>#</th><th>Student Name</th><th>Music &amp; Arts</th><th>PE &amp; Health</th><th>MAPEH</th><th>Status</th></tr></thead><tbody>`;
  currentStudents.forEach((s,i)=>{const g=gradeMap.get(s.id)||{};html+=`<tr data-student="${s.id}"><td>${i+1}</td><td>${esc(s.full_name)}</td><td><input class="final-grade" data-field="music_arts" aria-label="Music and Arts grade for ${esc(s.full_name)}" value="${esc(g.music_arts??'')}" placeholder="e.g. 90"></td><td><input class="final-grade" data-field="pe_health" aria-label="PE and Health grade for ${esc(s.full_name)}" value="${esc(g.pe_health??'')}" placeholder="e.g. 92"></td><td><input class="final-grade" data-field="mapeh_grade" aria-label="MAPEH grade for ${esc(s.full_name)}" value="${esc(g.mapeh_grade??'')}" placeholder="e.g. 91"></td><td class="row-status">${g.student_id?'Saved':'Not saved'}</td></tr>`;});
  html+='</tbody></table></div><div class="toolbar" style="margin-top:14px"><button id="saveAll" type="button">Save all grades</button><span id="saveStatus" class="note" aria-live="polite"></span></div><p class="note">Puwedeng maglagay ng numeric grade, INC, o ~. Iwanang blanko kung wala pang grade. Ang MAPEH grade ay ilalagay mo rin manually.</p>';
  $('gradeTable').innerHTML=html;
  $('saveAll').onclick=saveAllGrades;
  const pwPanel=document.createElement('section'); pwPanel.className='inner';
  pwPanel.innerHTML=`<h3>Student PIN Setup</h3><p class="note">Pumili ng student at magtalaga ng unique na 4-digit PIN. Ibigay ito nang pribado sa student.</p><label>Student<select id="pwStudent">${currentStudents.map(s=>`<option value="${s.id}">${esc(s.full_name)}</option>`).join('')}</select></label><label>4-digit PIN<input id="pwValue" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></label><button id="setPw" type="button">Save student password</button><span id="pwStatus" class="note" aria-live="polite"></span>`;
  $('gradeTable').appendChild(pwPanel);
  $('setPw').onclick=async()=>{const studentId=$('pwStudent').value, password=$('pwValue').value; if(!studentId||!/^\d{4}$/.test(password)){$('pwStatus').textContent='Pumili ng student at gumamit ng eksaktong 4-digit PIN.';return;} $('pwStatus').textContent='Saving...'; const {error}=await db.rpc('teacher_set_student_pin',{p_student_id:studentId,p_pin:password}); $('pwStatus').textContent=error?'Error: '+error.message:'PIN saved. Ibigay ito nang pribado sa student.'; if(!error)$('pwValue').value='';};
}
function validGrade(v){if(v==='')return true;if(['INC','~'].includes(v.toUpperCase()))return true;const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=100;}
async function saveAllGrades(){
  const rows=[];
  for(const s of currentStudents){
    const tr=document.querySelector(`tr[data-student="${s.id}"]`);if(!tr)continue;
    const values={};tr.querySelectorAll('.final-grade').forEach(input=>values[input.dataset.field]=input.value.trim());
    for(const [field,value] of Object.entries(values)){if(!validGrade(value)){alert(`Invalid grade for ${s.full_name}. Use 0–100, INC, or ~.`);return;}}
    if(Object.values(values).some(v=>v!==''))rows.push({student_id:s.id,term:currentTerm,music_arts:values.music_arts||null,pe_health:values.pe_health||null,mapeh_grade:values.mapeh_grade||null});
  }
  if(!rows.length){alert('Walang grades na ilalagay o ise-save.');return;}
  $('saveStatus').textContent='Saving...';
  const {error}=await db.from('historical_grades').upsert(rows,{onConflict:'student_id,term'});
  if(error){$('saveStatus').textContent='Save failed: '+error.message;return;}
  $('saveStatus').textContent=`Successfully saved ${rows.length} student records for Grade ${currentGrade}, Term ${currentTerm}.`;
  document.querySelectorAll('tr[data-student]').forEach(tr=>tr.querySelector('.row-status').textContent='Saved');
}
async function renderStudent(){
  const {data:g,error}=await db.from('historical_grades').select('*').eq('student_id',currentProfile.student_id).order('term');
  if(error){$('body').textContent=error.message;return;}
  let h='<h3>My MAPEH Grades</h3>';
  for(let t=1;t<=3;t++){const r=(g||[]).find(x=>x.term===t);h+=`<section class="inner"><h3>Term ${t}</h3>${r?`<p>Music &amp; Arts: ${esc(r.music_arts??'—')}</p><p>PE &amp; Health: ${esc(r.pe_health??'—')}</p><p><b>MAPEH: ${esc(r.mapeh_grade??'—')}</b></p>`:'<p class="note">No published grade yet.</p>'}</section>`;}
  $('body').innerHTML=h;
}
init();

$('studentSignin').addEventListener('click', async()=>{
  if(!db){$('studentMsg').textContent='I-connect muna ang portal.';return;}
  const firstName=$('studentName').value.trim(), gradeLevel=Number($('studentGrade').value), pin=$('studentPassword').value;
  $('studentMsg').textContent='Checking login...';
  const {data,error}=await db.rpc('student_portal_login',{p_first_name:firstName,p_grade_level:gradeLevel,p_pin:pin});
  if(error||!data){$('studentMsg').textContent='Hindi makapag-login. Suriin ang pangalan at assigned password.';return;}
  $('login').classList.add('hidden'); $('dash').classList.remove('hidden'); $('welcome').textContent='Welcome, '+data.first_name;
  let html=`<h3>My MAPEH Grades</h3><p>Grade ${data.grade_level}</p>`;
  for(let t=1;t<=3;t++){const g=(data.grades||[]).find(x=>Number(x.term)===t); html+=`<section class="inner"><h3>Term ${t}</h3>${g?`<p>Music &amp; Arts: ${esc(g.music_arts??'—')}</p><p>PE &amp; Health: ${esc(g.pe_health??'—')}</p><p><b>MAPEH: ${esc(g.mapeh_grade??'—')}</b></p>`:'<p class="note">No grade posted yet.</p>'}</section>`;}
  $('body').innerHTML=html;
});
