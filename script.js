/* Enhanced front-end behavior + local persistence.
   - Stores data in localStorage under 'htd_data'
   - Handles themes, confetti, charts, badges, habits, tasks, timer, journal, challenges, community feed
*/

(() => {
  // ---------- Helpers ----------
  const $ = (s, parent = document) => parent.querySelector(s);
  const $$ = (s, p = document) => Array.from((p || document).querySelectorAll(s));

  const uid = () => Math.random().toString(36).slice(2,9);

  // ---------- Persistence ----------
  const STORE_KEY = 'htd_data_v1';
  const defaultState = {
    points: 0,
    habits: [
      {id:'h1', name:'Workout', icon:'💪'},
      {id:'h2', name:'Early', icon:'⏰'},
      {id:'h3', name:'Water', icon:'💧'},
      {id:'h4', name:'Study', icon:'📚'},
      {id:'h5', name:'Journal', icon:'📝'}
    ],
    tasks: [], // {id, title, desc, est, habitId, created, completedAt}
    habitChecks: {}, // { dayIndex: {habitId: bool,...}, ... }  dayIndex 1..7
    journal: [],
    badges: [],
    challenges: [],
    community: []
  };

  function loadState(){ try { return JSON.parse(localStorage.getItem(STORE_KEY)) || defaultState } catch(e){ return defaultState } }
  function saveState(s){ localStorage.setItem(STORE_KEY, JSON.stringify(s)) }

  let state = loadState();

  // ---------- Theme ----------
  const applyAutoTheme = () => {
    const now = new Date(); const h = now.getHours();
    const useDark = (h >= 19 || h < 6);
    if(useDark) document.body.classList.add('dark');
    else document.body.classList.remove('dark');
    $('#themeToggle').checked = document.body.classList.contains('dark');
  };
  applyAutoTheme();
  $('#themeToggle').addEventListener('change', (e) => {
    document.body.classList.toggle('dark', e.target.checked);
  });

  // ---------- UI references ----------
  const habitIcons = $('#habitIcons');
  const habitGrid = $('#habitGrid');
  const assignHabit = $('#assignHabit');
  const pointsEl = $('#points');
  const motivation = $('#motivation');
  const pendingList = $('#pendingList');
  const completedList = $('#completedList');
  const pendingCount = $('#pendingCount');
  const completedCount = $('#completedCount');
  const badgesArea = $('#badgesArea');
  const badgeList = $('#badgeList');
  const weekChart = $('#weekChart');
  const weeklyCompletedEl = $('#weeklyCompleted');
  const habitPointsEl = $('#habitPoints');
  const communityModal = $('#communityModal');

  // ---------- Confetti (simple) ----------
  function confettiBurst(x=window.innerWidth/2, y=200){
    const num = 30;
    for(let i=0;i<num;i++){
      const el = document.createElement('div');
      el.className = 'confetti';
      el.style.position='fixed';
      el.style.left = (x + (Math.random()-0.5)*200)+'px';
      el.style.top = (y + (Math.random()-0.5)*40)+'px';
      el.style.width='8px'; el.style.height='10px';
      el.style.background = ['#ff476f','#ffd166','#06d6a0','#4dabf7','#a28cf7'][Math.floor(Math.random()*5)];
      el.style.transform = `rotate(${Math.random()*360}deg)`;
      el.style.opacity = '1';
      el.style.zIndex = 9999;
      document.body.appendChild(el);
      // animate
      const dx = (Math.random()-0.5)*600;
      const dy = 300 + Math.random()*200;
      el.animate([{transform:`translateY(0px) rotate(0deg)`},{transform:`translate(${dx}px, ${dy}px) rotate(${Math.random()*720}deg)`}], {duration:1500+Math.random()*800, easing:'cubic-bezier(.2,.8,.2,1)'});
      setTimeout(()=> el.remove(), 2200);
    }
  }

  // ---------- Badges logic ----------
  const BADGES = [
    {id:'b1', name:'Starter', pts:0, desc:'First task created'},
    {id:'b2', name:'Bookworm', pts:50, desc:'Earn 50 points'},
    {id:'b3', name:'Fitness Fanatic', pts:100, desc:'Earn 100 points'},
    {id:'b4', name:'Consistency', pts:200, desc:'Keep streaks up'},
  ];
  function checkBadges(){
    const p = state.points;
    const unlocked = BADGES.filter(b => p >= b.pts).map(b=>b.id);
    state.badges = unlocked;
    saveState(state);
    renderBadges();
  }
  function renderBadges(){
    badgesArea.innerHTML = '';
    badgeList.innerHTML = '';
    BADGES.forEach(b=>{
      const has = state.badges.includes(b.id);
      const el = document.createElement('div');
      el.className = 'badge';
      el.textContent = `${has ? '🏅' : '🔒'} ${b.name}`;
      badgesArea.appendChild(el);

      const el2 = document.createElement('div');
      el2.className='badge';
      el2.textContent = `${has ? '🏅' : '🔒'} ${b.name} — ${b.desc}`;
      badgeList.appendChild(el2);
    });
  }

  // ---------- Habits UI ----------
  function renderHabits(){
    habitIcons.innerHTML = '';
    assignHabit.innerHTML = '<option value="">Assign to habit (optional)</option>';
    state.habits.forEach(h=>{
      const pill = document.createElement('div');
      pill.className='habit-pill';
      pill.dataset.id = h.id;
      pill.innerHTML = `<span class="icon">${h.icon}</span><span>${h.name}</span>`;
      habitIcons.appendChild(pill);

      const opt = document.createElement('option');
      opt.value = h.id; opt.textContent = h.name;
      assignHabit.appendChild(opt);
    });
    renderHabitGrid();
  }

  // habit grid: 7 rows * N habits as checkboxes
  function renderHabitGrid(){
    habitGrid.innerHTML = '';
    const days = 7;
    for(let d=1; d<=days; d++){
      const row = document.createElement('div'); row.className='habit-row';
      const lbl = document.createElement('div'); lbl.className='day-label'; lbl.textContent = `Day ${d}`;
      row.appendChild(lbl);
      state.habits.forEach(h=>{
        const ch = document.createElement('input');
        ch.type='checkbox'; ch.dataset.habit = h.id; ch.dataset.day = d;
        const checked = (state.habitChecks[d] && state.habitChecks[d][h.id]);
        if(checked) ch.checked = true;
        ch.addEventListener('change', (e)=>{
          state.habitChecks[d] = state.habitChecks[d] || {};
          state.habitChecks[d][h.id] = e.target.checked;
          // reward points for checking on current day
          if(e.target.checked) { state.points += 2; state.habitPoints = (state.habitPoints||0)+2; showMotivation('Habit completed +2 pts!'); }
          saveState(state); renderSummary();
        });
        row.appendChild(ch);
      });
      habitGrid.appendChild(row);
    }
  }

  // ability to add custom habit
  $('#addCustomHabitBtn').addEventListener('click', ()=>{
    const name = prompt('Habit name (e.g., Meditation)');
    if(!name) return;
    const icon = prompt('Icon (emoji) e.g., 🧘‍♀️ — leave blank for default') || '✨';
    const hid = uid();
    state.habits.push({id:hid, name, icon});
    saveState(state); renderHabits(); showMotivation('Custom habit added!');
  });

  // ---------- Tasks ----------
  function renderTasks(){
    pendingList.innerHTML = ''; completedList.innerHTML = '';
    state.tasks.forEach(t=>{
      const li = document.createElement('li');
      const inner = document.createElement('div');
      inner.className = 'task-info';
      inner.innerHTML = `<strong>${t.title}</strong><div style="font-size:0.9rem;color:${getComputedStyle(document.body).color};">${t.desc||''}${t.habitId ? '<br/><small>Habit: '+(state.habits.find(h=>h.id===t.habitId)||{name:''}).name+'</small>':''}</div>`;
      li.appendChild(inner);
      const actions = document.createElement('div'); actions.className='actions';
      const completeBtn = document.createElement('button'); completeBtn.className='complete-btn'; completeBtn.textContent = t.completedAt ? '↺' : '✅';
      const del = document.createElement('button'); del.className='delete-btn'; del.textContent = '❌';
      actions.appendChild(completeBtn); actions.appendChild(del);
      li.appendChild(actions);

      // timer attachable
      li.dataset.id = t.id;
      if(t.completedAt) completedList.appendChild(li); else pendingList.appendChild(li);

      completeBtn.addEventListener('click', ()=>{
        toggleComplete(t.id);
      });
      del.addEventListener('click', ()=>{
        deleteTask(t.id);
      });
    });
    updateCounts();
  }

  function updateCounts(){
    pendingCount.textContent = state.tasks.filter(t=>!t.completedAt).length;
    completedCount.textContent = state.tasks.filter(t=>t.completedAt).length;
    pointsEl.textContent = state.points || 0;
    weeklyCompletedEl.textContent = state.tasks.filter(t=> t.completedAt && new Date(t.completedAt).getDay() === new Date().getDay()).length;
    habitPointsEl.textContent = state.habitPoints || 0;
  }

  function addTaskObj(t){
    state.tasks.push(t); saveState(state); renderTasks(); showMotivation('Task added'); checkBadges();
  }

  function toggleComplete(id){
    const t = state.tasks.find(x=>x.id===id);
    if(!t) return;
    if(!t.completedAt){
      t.completedAt = new Date().toISOString();
      // reward points
      state.points = (state.points||0) + (t.est? Math.round(t.est/5) + 5 : 10);
      confettiBurst();
      showMotivation(['Nice! + points earned','Amazing! Keep going','Great job completing that!'][Math.floor(Math.random()*3)]);
    } else {
      // uncomplete => remove timestamp (no point deduction)
      t.completedAt = null;
      showMotivation('Moved back to pending — try again!');
    }
    saveState(state); renderTasks(); checkBadges();
  }

  function deleteTask(id){
    state.tasks = state.tasks.filter(t=>t.id!==id);
    saveState(state); renderTasks(); showMotivation('Task removed');
  }

  // ---------- Task form ----------
  $('#taskForm').addEventListener('submit', (e)=>{
    e.preventDefault();
    const title = $('#taskTitle').value.trim();
    if(!title) return;
    const desc = $('#taskDesc').value.trim();
    const est = Number($('#taskEstimate').value) || 0;
    const habitId = $('#assignHabit').value || null;
    const t = {id:uid(), title, desc, est, habitId, created: new Date().toISOString(), completedAt: null};
    addTaskObj(t);
    $('#taskForm').reset();
  });

  // ---------- Timer ----------
  let timerInterval = null, timerSeconds = 0, timerTargetTaskId = null;
  function formatTime(s){ const m = Math.floor(s/60).toString().padStart(2,'0'); const r = (s%60).toString().padStart(2,'0'); return `${m}:${r}`}
  $('#startTimer').addEventListener('click', ()=>{
    // attach to first pending task if none selected
    if(!timerTargetTaskId){
      const t = state.tasks.find(t=>!t.completedAt);
      if(t) timerTargetTaskId = t.id;
      else { showMotivation('No pending tasks to time.'); return; }
    }
    if(!timerInterval) {
      timerInterval = setInterval(()=>{ timerSeconds++; $('#timerDisplay').textContent = formatTime(timerSeconds); }, 1000);
    }
  });
  $('#pauseTimer').addEventListener('click', ()=>{ if(timerInterval){ clearInterval(timerInterval); timerInterval = null; }});
  $('#stopTimer').addEventListener('click', ()=>{
    if(timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    if(timerTargetTaskId && timerSeconds>0){
      // reward small points for time spent
      state.points += Math.floor(timerSeconds/60)*2;
      showMotivation(`+${Math.floor(timerSeconds/60)*2} pts for focused time`);
      checkBadges(); saveState(state); renderTasks(); updateCounts();
    }
    timerSeconds = 0; timerTargetTaskId = null; $('#timerDisplay').textContent = '00:00';
  });

  // ---------- Journal ----------
  $('#saveJournal').addEventListener('click', ()=>{
    const mood = $('#mood').value;
    const text = $('#journalText').value.trim();
    if(!text) { showMotivation('Write a few lines to save your journal'); return; }
    const entry = {id:uid(), mood, text, date:new Date().toISOString()};
    state.journal.unshift(entry); saveState(state); renderJournal(); $('#journalText').value='';
    showMotivation('Journal saved — nice reflection!');
  });
  function renderJournal(){
    const box = $('#journalList'); box.innerHTML = '';
    state.journal.slice(0,8).forEach(j=>{
      const d = new Date(j.date).toLocaleString();
      const el = document.createElement('div'); el.style.padding='8px'; el.style.borderBottom='1px solid rgba(0,0,0,0.04)';
      el.innerHTML = `<div><strong>${j.mood}</strong> <small style="color:var(--muted)">${d}</small></div><div>${j.text}</div>`;
      box.appendChild(el);
    });
  }

  // ---------- Challenges (local) ----------
  $('#challengeForm').addEventListener('submit', (e)=>{
    e.preventDefault();
    const name = $('#challengeName').value.trim(); const days = Number($('#challengeDays').value)||7;
    const ch = {id:uid(), name, days, created:new Date().toISOString()};
    state.challenges.unshift(ch); saveState(state); renderChallenges(); $('#challengeForm').reset();
    showMotivation('Challenge created! Share it with friends.');
  });
  function renderChallenges(){
    $('#challengeList').innerHTML = '';
    state.challenges.forEach(c=>{
      const el = document.createElement('div'); el.className='challenge-item';
      el.innerHTML = `<strong>${c.name}</strong> — ${c.days} day(s) <button class="small" style="margin-left:8px">Join</button>`;
      $('#challengeList').appendChild(el);
    });
  }

  // ---------- Community demo feed ----------
  $('#openCommunity').addEventListener('click', ()=>{ communityModal.style.display='flex'; renderCommunity(); });
  $('#closeCommunity').addEventListener('click', ()=> communityModal.style.display='none');
  function renderCommunity(){
    const feed = $('#communityFeed'); feed.innerHTML = '';
    state.community.slice().reverse().forEach(p=>{
      const el = document.createElement('div'); el.style.padding='8px'; el.style.borderBottom='1px solid rgba(0,0,0,0.06)';
      el.innerHTML = `<strong>${p.title}</strong><div style="color:var(--muted)">${p.text}</div>`;
      feed.appendChild(el);
    });
  }

  // ---------- Motivation helper ----------
  function showMotivation(txt){
    $('#motivation').textContent = txt;
    setTimeout(()=>{ if($('#motivation').textContent===txt) $('#motivation').textContent=''; }, 4500);
  }

  // ---------- Charts (simple weekly bar) ----------
  function drawWeekChart(){
    const ctx = weekChart.getContext('2d');
    const w = weekChart.width, h = weekChart.height;
    ctx.clearRect(0,0,w,h);
    // sample: count completed tasks per day for last 7 days
    const counts = new Array(7).fill(0);
    const now = new Date();
    state.tasks.forEach(t=>{
      if(t.completedAt){
        const d = new Date(t.completedAt);
        const diffDays = Math.floor((now - d) / (1000*60*60*24));
        if(diffDays < 7) counts[6 - diffDays]++; // recent on right
      }
    });
    const max = Math.max(1, ...counts);
    const margin = 12;
    const barW = (w - margin*2) / counts.length;
    counts.forEach((c,i)=>{
      const barH = (c / max) * (h - 30);
      const x = margin + i*barW + 8;
      const y = h - barH - 12;
      ctx.fillStyle = 'rgba(43,157,255,0.9)';
      ctx.fillRect(x, y, barW - 16, barH);
      ctx.fillStyle = '#222'; ctx.font='12px sans-serif';
      ctx.fillText(c, x + (barW-16)/2 - 4, y - 6);
      ctx.fillStyle = '#666'; ctx.fillText(['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i], x, h - 2);
    });
  }

  // ---------- Init / render ----------
  function renderAll(){
    renderHabits(); renderTasks(); renderJournal(); renderChallenges(); renderBadges(); drawWeekChart(); updateCounts();
  }
  renderAll();
  checkBadges();

  // draw chart periodically
  setInterval(drawWeekChart, 4000);

  // ---------- helper for initial seed community -->
  if(!state.community || state.community.length===0){
    state.community = [{id:uid(), title:'Welcome!', text:'This demo community shows how a real social feed could look.'}];
    saveState(state);
  }

  // expose a few functions for debug (window._htd = ...)
  window._htd = {state, saveState, renderAll, confettiBurst};
})();
