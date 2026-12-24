// PLAYZONE — vanilla JavaScript + Supabase Auth/Database
// Вставь Project URL и anon key из Supabase. Никогда не публикуй service_role key.
const SUPABASE_URL = "YOUR_SUPABASE_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";
const supabaseReady = window.supabase && SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("YOUR_") && !SUPABASE_ANON_KEY.includes("YOUR_");
const db = supabaseReady ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const state = { user:null, profile:{coins:0,xp:0,username:"Гость"}, signup:false, game:null, rpsWins:0 };
const $ = id => document.getElementById(id);
let toastTimer;
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600)}
function showModal(id){$(id).classList.add("open");$(id).setAttribute("aria-hidden","false")}
function hideModal(id){$(id).classList.remove("open");$(id).setAttribute("aria-hidden","true")}
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>hideModal(b.dataset.close)));
document.querySelectorAll(".modal-backdrop").forEach(el=>el.addEventListener("click",e=>{if(e.target===el)hideModal(el.id)}));
document.addEventListener("keydown",e=>{if(e.key==="Escape")document.querySelectorAll(".modal-backdrop.open").forEach(m=>hideModal(m.id))});

function renderProfile(){
  $("coinBalance").textContent=state.profile.coins;
  $("profileName").textContent=state.profile.username||"Гость";
  $("profileStatus").textContent=state.user ? state.user.email : "Войди, чтобы сохранять прогресс";
  $("userLabel").textContent=state.user ? (state.profile.username||"Аккаунт") : "Войти";
  $("xpText").textContent=`${state.profile.xp%100} / 100 XP`;
  $("xpBar").style.width=`${state.profile.xp%100}%`;
}
async function loadProfile(){
  if(!db||!state.user){renderProfile();return}
  const {data,error}=await db.from("profiles").select("username,coins,xp").eq("id",state.user.id).single();
  if(error){console.error(error);return}
  state.profile={...data};renderProfile();
}
async function award(kind){
  if(!state.user||!db){toast("Награды сохраняются после подключения аккаунта Supabase.");return}
  const {data,error}=await db.rpc("claim_game_reward",{p_kind:kind});
  if(error){toast(error.message);return}
  state.profile.coins=data.coins;state.profile.xp=data.xp;renderProfile();
  toast(`+${data.awarded} PC · награда получена!`);
}
async function dailyBonus(){
  if(!state.user||!db){toast("Подключи Supabase и войди, чтобы получать ежедневный бонус.");return}
  const {data,error}=await db.rpc("claim_daily_bonus");
  if(error){toast(error.message);return}
  if(!data.awarded){toast("Ежедневный бонус уже получен. Загляни завтра!");return}
  state.profile.coins=data.coins;state.profile.xp=data.xp;renderProfile();toast("+15 PC · ежедневный бонус!");
}
$("dailyBonus").addEventListener("click",dailyBonus);

$("authOpen").addEventListener("click",()=>{if(state.user){if(confirm("Выйти из аккаунта?"))signOut()}else{showModal("authModal")}});
$("authSwitch").addEventListener("click",()=>{state.signup=!state.signup;$("authTitle").textContent=state.signup?"Создать аккаунт":"Добро пожаловать!";$("authSubmit").textContent=state.signup?"Зарегистрироваться":"Войти";$("authSwitch").textContent=state.signup?"Уже есть аккаунт? Войти":"Нет аккаунта? Зарегистрироваться";$("authMessage").textContent=""});
$("authForm").addEventListener("submit",async e=>{
  e.preventDefault();const email=$("email").value.trim(),password=$("password").value;
  if(!db){$("authMessage").textContent="Сначала настрой Supabase: смотри README.md.";return}
  $("authSubmit").disabled=true;
  const result=state.signup?await db.auth.signUp({email,password}):await db.auth.signInWithPassword({email,password});
  $("authSubmit").disabled=false;
  if(result.error){$("authMessage").textContent=result.error.message;return}
  if(state.signup&&!result.data.session){$("authMessage").textContent="Проверь почту и подтверди регистрацию.";return}
  state.user=result.data.user;await loadProfile();hideModal("authModal");toast("Ты вошёл в PLAYZONE!");
});
async function signOut(){if(db)await db.auth.signOut();state.user=null;state.profile={coins:0,xp:0,username:"Гость"};renderProfile();toast("Ты вышел из аккаунта")}
async function initAuth(){if(!db){renderProfile();return}const {data}=await db.auth.getSession();state.user=data.session?.user||null;await loadProfile();db.auth.onAuthStateChange((_event,session)=>{state.user=session?.user||null;loadProfile()})}
initAuth();

const gameTitles={rps:"Камень, ножницы, бумага",guess:"Угадай число",ttt:"Крестики-нолики",reaction:"Тест реакции",memory:"Найди пары"};
document.querySelectorAll("[data-game]").forEach(b=>b.addEventListener("click",()=>openGame(b.dataset.game)));
function openGame(kind){state.game=kind;$("gameTitle").textContent=gameTitles[kind];showModal("gameModal");({rps:renderRps,guess:renderGuess,ttt:renderTtt,reaction:renderReaction,memory:renderMemory})[kind]()}
function gameHTML(html){$("gameContent").innerHTML=html}
function finishGame(kind,won=false){award(kind);if(won)state.rpsWins++}

function renderRps(){
 gameHTML(`<p class="game-prompt">Выбери свой ход. Победа приносит 20 PC, ничья — 5 PC.</p><div class="choice-row"><button class="choice-btn" data-pick="rock">✊</button><button class="choice-btn" data-pick="paper">✋</button><button class="choice-btn" data-pick="scissors">✌️</button></div><div class="result-line" id="rpsResult">Твой ход?</div><button class="button button-ghost game-action" id="rpsAgain">Сыграть ещё</button>`);
 const names={rock:"Камень",paper:"Бумага",scissors:"Ножницы"},emoji={rock:"✊",paper:"✋",scissors:"✌️"};
 document.querySelectorAll("[data-pick]").forEach(btn=>btn.onclick=()=>{
  const you=btn.dataset.pick,bot=["rock","paper","scissors"][Math.floor(Math.random()*3)];
  const win=you!==bot&&((you==="rock"&&bot==="scissors")||(you==="paper"&&bot==="rock")||(you==="scissors"&&bot==="paper"));
  const draw=you===bot;$("rpsResult").textContent=`${emoji[you]} ${names[you]} · ${emoji[bot]} ${names[bot]} — ${draw?"Ничья!":win?"Ты победил!":"В этот раз победил компьютер."}`;
  finishGame("rps",win);
 });
 $("rpsAgain").onclick=renderRps;
}
function renderGuess(){
 const secret=1+Math.floor(Math.random()*30);let tries=0,done=false;
 gameHTML(`<p class="game-prompt">Я загадал число от 1 до 30. У тебя 7 попыток.</p><input class="game-input" id="guessInput" type="number" min="1" max="30" placeholder="Твоё число"><p class="result-line" id="guessResult">Попыток: 0 / 7</p><button class="button button-primary game-action" id="guessTry">Проверить</button>`);
 $("guessTry").onclick=()=>{if(done)return;const n=Number($("guessInput").value);if(!Number.isInteger(n)||n<1||n>30){$("guessResult").textContent="Введи целое число от 1 до 30.";return}tries++;if(n===secret){done=true;$("guessResult").textContent=`Верно! Это было ${secret}.`;finishGame("guess",true)}else if(tries>=7){done=true;$("guessResult").textContent=`Попытки закончились. Было загадано ${secret}.`;finishGame("guess",false)}else $("guessResult").textContent=`${n<secret?"Моё число больше ↑":"Моё число меньше ↓"} · ${tries}/7`;};
}
function renderTtt(){
 let board=Array(9).fill(""),over=false;
 gameHTML(`<p class="game-prompt">Ты играешь за ✕. Бот играет за ○.</p><div class="board">${board.map((_,i)=>`<button class="cell-btn" data-cell="${i}"></button>`).join("")}</div><div class="result-line" id="tttResult">Твой ход!</div><button class="button button-ghost game-action" id="tttAgain">Новая игра</button>`);
 const wins=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
 const check=()=>wins.find(line=>line.every(i=>board[i]===board[line[0]])&&board[line[0]]);
 const draw=()=>document.querySelectorAll("[data-cell]").forEach((b,i)=>b.textContent=board[i]);
 const end=(msg,won)=>{over=true;$("tttResult").textContent=msg;finishGame("ttt",won)};
 document.querySelectorAll("[data-cell]").forEach(b=>b.onclick=()=>{const i=+b.dataset.cell;if(over||board[i])return;board[i]="✕";draw();if(check()){end("Ты победил! +20 PC",true);return}if(board.every(Boolean)){end("Ничья!",false);return}let choices=board.map((v,j)=>v?null:j).filter(v=>v!==null);board[choices[Math.floor(Math.random()*choices.length)]]="○";draw();if(check())end("Бот победил. Попробуй ещё!",false);else if(board.every(Boolean))end("Ничья!",false)});
 $("tttAgain").onclick=renderTtt;
}
function renderReaction(){
 let mode="idle",start=0,timer;
 gameHTML(`<p class="game-prompt">Нажми кнопку, когда она станет зелёной. Не нажимай раньше времени!</p><button class="reaction-box" id="reactionBox">НАЖМИ, ЧТОБЫ НАЧАТЬ</button><div class="result-line" id="reactionResult"></div>`);
 const box=$("reactionBox");box.onclick=()=>{
  if(mode==="idle"){mode="wait";box.className="reaction-box waiting";box.textContent="ЖДИ ЗЕЛЁНЫЙ СИГНАЛ…";$("reactionResult").textContent="";timer=setTimeout(()=>{mode="ready";start=performance.now();box.className="reaction-box ready";box.textContent="ЖМИ!";},1200+Math.random()*2800)}
  else if(mode==="wait"){clearTimeout(timer);mode="idle";box.className="reaction-box";box.textContent="Слишком рано! Ещё раз";$("reactionResult").textContent="Подожди зелёного сигнала."}
  else if(mode==="ready"){const ms=Math.round(performance.now()-start);mode="idle";box.className="reaction-box";box.textContent="ЕЩЁ РАЗ";$("reactionResult").textContent=`Твоя реакция: ${ms} мс`;finishGame("reaction",ms<350)}
 };
}
function renderMemory(){
 const symbols=["🐸","🍉","🚀","🎧","🦊","⭐","🍩","⚽"];let cards=[...symbols,...symbols].sort(()=>Math.random()-.5),open=[],matched=0,locked=false,moves=0;
 gameHTML(`<p class="game-prompt">Найди 8 пар одинаковых карточек.</p><div class="memory-grid">${cards.map((s,i)=>`<button class="memory-card" data-memory="${i}">?</button>`).join("")}</div><div class="result-line" id="memoryResult">Ходы: 0</div>`);
 document.querySelectorAll("[data-memory]").forEach(b=>b.onclick=()=>{const i=+b.dataset.memory;if(locked||b.classList.contains("matched")||open.includes(i))return;b.textContent=cards[i];open.push(i);if(open.length===2){moves++;$("memoryResult").textContent=`Ходы: ${moves}`;const [a,c]=open;if(cards[a]===cards[c]){[a,c].forEach(j=>document.querySelector(`[data-memory="${j}"]`).classList.add("matched"));matched+=2;open=[];if(matched===16){$("memoryResult").textContent=`Готово за ${moves} ходов!`;finishGame("memory",true)}}else{locked=true;setTimeout(()=>{[a,c].forEach(j=>document.querySelector(`[data-memory="${j}"]`).textContent="?");open=[];locked=false},700)}}});
}
renderProfile();
