"use strict";
const $=id=>document.getElementById(id);
const esc=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const colors=["#274E91","#137890","#915D3E","#E8BA31","#27744F","#71519B"];
const pawns=["#a3402b","#305f9b","#704091","#14766b","#805b16"];
const cells="I3 H3 G4 F3 E2 D1 D2 E3 E4 F4 G5 G6 F6 E6 D7 C8 B8 B9 B10 B11 C11 D10 E10 F10 G10 H9 I10 I11 I12 H11 G11 F11 E12 E13 D13 D14 E15 F15 G16 F16 E16 E17".split(" ").map((s,i)=>{
  const row=s.charCodeAt(0)-65,col=Number(s.slice(1));
  return [22+col*13.35+row%2*6.675+(i===0?-.6:i===26?.8:i===40?1:0),46+row*11.57+(i===0?2.2:i===26?2.4:i===40?-1.5:0)];
});
const deckMode=document.body.dataset.mode==="decks";
const gameKey=deckMode?"geokod-expedition-decks-v1":"geokod-expedition-v1";
const shuffled=ids=>{const deck=[...ids];for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}return deck};
const idsFor=t=>atlas.cards.map((card,i)=>card.t===t?i:-1).filter(i=>i>=0);
const bonus=pos=>pos===11||pos===32;
let g=null,count=2,names=["","","","",""];
try{const saved=JSON.parse(localStorage.getItem(gameKey));if(saved?.v===1&&Array.isArray(saved.players)&&saved.players.length>=2&&saved.players.length<=5&&saved.players[saved.turn]&&saved.decks?.length===6&&(["roll","move","question","answer","result"].includes(saved.phase)||(deckMode&&saved.phase==="pick")))g=saved}catch{}
function save(){try{if(g)localStorage.setItem(gameKey,JSON.stringify(g));else localStorage.removeItem(gameKey)}catch{}}
function start(){g={v:1,players:names.slice(0,count).map((name,i)=>({name:name.trim()||"Команда "+(i+1),pos:0,score:0,topics:[]})),decks:atlas.themes.map((_,t)=>shuffled(idsFor(t))),turn:0,round:1,phase:"roll",roll:0,card:null,endRound:false,note:""};update()}
function update(){save();render()}
const waitForFrame=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const dieSpots=[[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
const dieFaces=dieSpots.map((spots,i)=>'<span class="die-face face-'+(i+1)+'">'+spots.map(n=>'<i style="grid-area:'+ (1+Math.floor(n/3))+' / '+(1+n%3)+'"></i>').join("")+'</span>').join("");
function makeRollMarker(value){
  const marker=document.createElement("div");
  marker.className="roll-marker";
  marker.setAttribute("aria-hidden","true");
  const rotations=["rotateY(0deg)","rotateY(-90deg)","rotateX(-90deg)","rotateX(90deg)","rotateY(90deg)","rotateY(180deg)"];
  marker.style.setProperty("--die-result",rotations[value-1]);
  marker.innerHTML='<div class="die-stage"><div class="die-cube">'+dieFaces+'</div></div><b>Бросок…</b>';
  $("mapframe").append(marker);
  return marker;
}
async function roll(){
  if(!g||g.phase!=="roll")return;
  const game=g,player=g.players[g.turn];
  g.roll=1+Math.floor(Math.random()*6);
  g.origin=player.pos;
  g.phase="move";
  g.note="";
  update();
  const marker=makeRollMarker(g.roll);
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  try{
    const rect=$("mapframe").getBoundingClientRect();
    if(rect.bottom<100||rect.top>window.innerHeight-100)$("mapframe").scrollIntoView({block:"center",behavior:"instant"});
    await waitForFrame(reduced?0:900);
    if(g!==game)return;
    marker.querySelector("b").textContent="Выпало "+g.roll;
    const destination=Math.min(42,g.origin+g.roll);
    while(player.pos<destination){
      player.pos++;
      g.players.forEach((other,i)=>{
        const token=$("tokens").children[i];
        const [x,y]=tokenPosition(other,i);
        token.style.left=x+"%";
        token.style.top=y+"%";
        token.title=other.name+" · "+other.pos;
      });
      $("step-status").textContent="Выпало "+g.roll+" · Клетка "+player.pos+" из 42";
      await waitForFrame(reduced?0:300);
      if(g!==game)return;
    }
    drawForRoll();
  }finally{marker.remove()}
}
function drawForRoll(){
  const player=g.players[g.turn];
  // A saved move stores the start and the single committed dice result.
  if(!Number.isInteger(g.origin))g.origin=player.pos;
  player.pos=Math.min(42,g.origin+g.roll);
  g.note="";
  if(deckMode){
    g.phase="pick";
    update();
    $("packs").querySelector("button:enabled")?.focus();
    return;
  }
  drawCard((player.pos-1)%6);
}
function drawCard(theme){
  const deck=g.decks[theme];
  if(!deck.length)deck.push(...shuffled(idsFor(theme)));
  g.card=deck.shift();
  g.phase="question";
  g.note="";
  update();
}
function reveal(){if(g.phase==="question"){g.phase="answer";update()}}
function verdict(right){
 const p=g.players[g.turn];
 if(g.phase!=="answer")return;
 const c=atlas.cards[g.card],notes=[];
 // Already-open cards from older saves have no recorded starting square.
 const legacyTurn=!Number.isInteger(g.origin);
 if(right){
   p.score++;
   if(!p.topics.includes(c.t))p.topics.push(c.t);
   notes.push(p.name+" получает 1 балл.");
 }else{
   if(!deckMode)g.decks[c.t].push(g.card);
   if(!legacyTurn)p.pos=g.origin;
   notes.push(p.name+(p.pos?" остаётся на клетке "+p.pos+".":" остаётся на старте."));
 }
 if((right||legacyTurn)&&bonus(p.pos)){
   p.pos++;
   notes.push("Бонус! Фишка переходит на клетку "+p.pos+".");
 }
 if((right||legacyTurn)&&p.pos===42&&!g.endRound){
   g.endRound=true;
   notes.push("Финиш! Завершаем текущий круг.");
 }
 delete g.origin;
 g.note=notes.join(" ");g.card=null;g.turn=(g.turn+1)%g.players.length;
 if((g.turn===0&&g.endRound)||(deckMode&&g.decks.every(deck=>deck.length===0)))g.phase="result";else{if(g.turn===0)g.round++;g.phase="roll"}update()}
const chip=i=>'<span class="chip" style="background:'+pawns[i]+'">'+(i+1)+'</span>';
const key=t=>'<span class="key"><i class="dot" style="--dot:'+colors[t]+'"></i>'+esc(atlas.themes[t])+'</span>';
function tokenPosition(player,index){
 const group=g.players.map((p,i)=>p.pos===player.pos?i:-1).filter(i=>i>=0);
 const offset=group.indexOf(index)-(group.length-1)/2;
 const [x,y]=player.pos?cells[player.pos-1]:[cells[0][0]-2,cells[0][1]+9];
 return [(x+offset*2.8)/297*100,y/210*100];
}
function tokenHTML(){
 if(!g)return "";
 return g.players.map((p,i)=>{
   const [x,y]=tokenPosition(p,i);
   return '<span class="token '+(i===g.turn&&g.phase!=="result"?"active":"")+'" style="left:'+x+'%;top:'+y+'%;background:'+pawns[i]+'" title="'+esc(p.name)+' · '+p.pos+'">'+(i+1)+'</span>';
 }).join("");
}
function scoreboard(){return '<hr class="hr"><h3>Счёт экспедиции</h3>'+g.players.map((p,i)=>'<div class="player">'+chip(i)+'<strong>'+esc(p.name)+'</strong><small>'+p.topics.length+'/6 тем · '+p.score+' б.</small></div>').join("")}
function render(){
 $("zoom").disabled=g?.phase==="move";
 if(deckMode)renderPacks();
 $("tokens").innerHTML=tokenHTML();const pane=$("panel");
 if(!g){pane.innerHTML='<h2>Новая экспедиция</h2><p class="muted">От 2 до 5 команд на одном экране. Ваша цель — собрать все шесть тем.</p><b>Сколько команд играет?</b><div class="count">'+[2,3,4,5].map(n=>'<button data-count="'+n+'" aria-pressed="'+(n===count)+'">'+n+'</button>').join("")+'</div><b>Названия команд</b>'+names.slice(0,count).map((n,i)=>'<label class="field">'+chip(i)+'<input maxlength="28" type="text" data-name="'+i+'" aria-label="Название команды '+(i+1)+'" placeholder="Команда '+(i+1)+'" value="'+esc(n)+'"></label>').join("")+'<button class="primary" data-act="start">Начать игру</button>';return}
 const p=g.players[g.turn];let content="";
 if(g.phase==="result"){const rank=[...g.players].sort((a,b)=>b.topics.length-a.topics.length||b.score-a.score);const wins=rank.filter(x=>x.topics.length===rank[0].topics.length&&x.score===rank[0].score);pane.innerHTML='<div class="turnhead">Финиш · круг '+g.round+'</div><h2>Итоги экспедиции</h2><p class="answer"><b>'+(wins.length>1?"Ничья! ":"Победитель — ")+wins.map(x=>esc(x.name)).join(", ")+'</b></p>'+scoreboard()+'<button class="primary" data-act="again">Сыграть ещё раз</button>';return}
 if(g.phase==="move")content='<p id="step-status" class="note">Кубик вращается…</p>';
 if(g.phase==="roll"){content=(g.note?'<p class="note">'+esc(g.note)+'</p>':'')+'<button class="primary" data-act="roll">Бросить кубик</button>'}
 if(!deckMode&&(g.phase==="question"||g.phase==="answer")){const c=atlas.cards[g.card];content='<p class="minor">На кубике '+g.roll+'</p><p>'+key(c.t)+'</p><img class="photo" alt="Иллюстрация к карточке" src="'+c.img+'"><p class="question">'+esc(c.q)+'</p>'+(bonus(p.pos)?'<p class="note">Бонусная клетка · за верный ответ ещё один шаг.</p>':'')+(g.phase==="question"?'<button class="primary" data-act="reveal">Показать ответ</button>':'<p class="answer" tabindex="-1"><b>Ответ</b><br>'+esc(c.a)+'</p><div class="twocol"><button class="secondary" data-act="wrong">Ошибка</button><button class="primary" data-act="right">Верно</button></div>')}
 if(deckMode&&["pick","question","answer"].includes(g.phase)){
   const theme=(p.pos-1)%6;
   let instruction="Ваша карточка уже открыта.";
   if(g.phase==="pick")instruction=g.decks[theme].length?"Раскройте подсвеченную колоду и выберите карту рубашкой вверх.":"В этой колоде закончились карты. Выберите любую из оставшихся колод.";
   content='<p class="minor">На кубике '+g.roll+'</p><p class="arrival">Клетка '+p.pos+' · '+esc(atlas.themes[theme])+'</p><p>'+instruction+'</p>';
   if(bonus(p.pos))content+='<p class="note">Верный ответ даёт ещё один шаг.</p>';
   if(g.phase!=="pick")content+='<button class="primary" data-act="resume">Открыть карточку</button>';
 }
 pane.innerHTML='<div class="turnhead"><b>Круг '+g.round+'</b><span>'+(p.pos?"Клетка "+p.pos+" / 42":"Старт")+'</span></div><h2>'+chip(g.turn)+' '+esc(p.name)+'</h2>'+content+scoreboard()+'<div class="actions"><button data-act="restart" class="quiet">Начать заново</button></div>';
}
function canPick(theme){
  if(!g||g.phase!=="pick"||!g.decks[theme]?.length)return false;
  const landing=(g.players[g.turn].pos-1)%6;
  return theme===landing||g.decks[landing].length===0;
}
function showFan(theme){
  if(!canPick(theme))return;
  const symbols=["✥","≈","△","✺","❧","✧"];
  const backs=g.decks[theme].map((_,i)=>
    '<button type="button" class="blind-card" data-theme="'+theme+'" data-slot="'+i+'" style="--i:'+i+'" aria-label="Выбрать закрытую карту '+(i+1)+'"><span class="blind-corner" aria-hidden="true">✦</span><span class="blind-emblem" aria-hidden="true">'+symbols[theme]+'</span><span class="blind-number" aria-hidden="true">'+String(i+1).padStart(2,"0")+'</span></button>'
  ).join("");
  const player=g.players[g.turn];
  const intro='<p class="fan-intro">'+esc(player.name)+' · Клетка '+player.pos+'. Выберите одну закрытую карту.</p>';
  modal(atlas.themes[theme],intro+'<div class="fan-grid" style="--deck-color:'+colors[theme]+'">'+backs+'</div>',false,true);
}
function selectCard(theme,index){
  if(!canPick(theme)||!Number.isInteger(index)||index<0||index>=g.decks[theme].length)return;
  g.card=g.decks[theme].splice(index,1)[0];
  g.phase="question";
  update();
  showCard();
}
function renderPacks(){
  const active=g&&["pick","question","answer"].includes(g.phase)?(g.players[g.turn].pos-1)%6:-1;
  $("deckhint").textContent=active<0?"":("Клетка "+g.players[g.turn].pos+" · "+atlas.themes[active]);
  if(!$("packs").children.length){
    const covers=[1,4,0,6,4,2];
    atlas.themes.forEach((theme,t)=>{
      const button=document.createElement("button");
      button.type="button";
      button.className="pack";
      button.style.setProperty("--ink",colors[t]);
      const image=atlas.cards[idsFor(t)[covers[t]]].img;
      button.innerHTML='<img alt="" src="'+image+'"><span class="pack-count"></span><span class="pack-title">'+esc(theme)+'</span><span class="pack-tab"></span>';
      button.onclick=()=>{
        if(canPick(t))showFan(t);
        else if(g&&["question","answer"].includes(g.phase)&&atlas.cards[g.card].t===t)showCard();
      };
      $("packs").append(button);
    });
  }
  Array.from($("packs").children).forEach((button,t)=>{
    const available=g?g.decks[t].length:idsFor(t).length;
    const resume=g&&["question","answer"].includes(g.phase)&&atlas.cards[g.card].t===t;
    button.disabled=!(canPick(t)||resume);
    button.querySelector(".pack-count").textContent=available+" / "+idsFor(t).length;
    button.querySelector(".pack-tab").textContent=resume?"Открыть карту":canPick(t)?"Выбрать карту":"";
  });
}
function showCard(){
  if(!deckMode||!g||!["question","answer"].includes(g.phase))return;
  const card=atlas.cards[g.card],p=g.players[g.turn];
  const caption='Клетка '+p.pos+' · '+atlas.themes[card.t];
  let body='<p class="minor">'+esc(p.name)+'</p><img class="photo deck-photo" src="'+card.img+'" alt="Иллюстрация к вопросу"><p class="question">'+esc(card.q)+'</p>';
  if(g.phase==="question"){
    body+='<button class="cover-answer" data-card="reveal">Нажмите, чтобы открыть ответ</button>';
  }else{
    body+='<p class="answer" tabindex="-1"><b>Ответ</b><br>'+esc(card.a)+'</p><div class="twocol card-actions"><button class="secondary" data-card="wrong">Неверно</button><button class="primary" data-card="right">Верно</button></div>';
  }
  const face='<article class="chosen-card" style="--deck-color:'+colors[card.t]+'">'+body+'</article>';
  modal(caption,face);
  $("dialogbody").querySelector(g.phase==="question"?".cover-answer":".answer")?.focus({preventScroll:true});
}
function modal(title,html,big=false,fan=false){const d=$("dialog");d.classList.toggle("fan-dialog",fan);d.classList.toggle("large",big);$("dialogtitle").textContent=title;$("dialogbody").innerHTML=html;if(!d.open)d.showModal();d.scrollTop=0}
function reset(){if($("dialog").open)$("dialog").close();names=g.players.map(x=>x.name);count=names.length;while(names.length<5)names.push("");g=null;update()}
const actions={start,roll,reveal,resume:showCard,right:()=>verdict(true),wrong:()=>verdict(false),again:reset,restart:()=>modal("Начать игру заново?","<p>Текущие позиции и баллы будут сброшены.</p><button class='primary' id='confirm'>Начать заново</button>")};
$("panel").onclick=e=>{const btn=e.target.closest("button");if(!btn)return;if(btn.dataset.count){count=Number(btn.dataset.count);render()}else actions[btn.dataset.act]?.()};
$("panel").oninput=e=>{if(e.target.dataset.name!==undefined)names[Number(e.target.dataset.name)]=e.target.value};
$("dialogbody").onclick=e=>{if(e.target.id==="confirm"){reset();return}
 const button=e.target.closest("button");
 if(button?.dataset.slot!==undefined){
   selectCard(Number(button.dataset.theme),Number(button.dataset.slot));
   return;
 }
 const action=button?.dataset.card;
 if(action==="reveal"&&g?.phase==="question"){reveal();showCard()}
 if((action==="right"||action==="wrong")&&g?.phase==="answer"){
   const face=$("dialogbody").querySelector(".chosen-card");
   verdict(action==="right");
   face.querySelectorAll("button").forEach(b=>b.disabled=true);
   face.classList.add("leaving");
   const finish=()=>{
     if($("dialog").open&&$("dialogbody").contains(face)){
       $("dialog").close();
       $("panel").querySelector(".primary")?.focus();
     }
   };
   if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)finish();
   else setTimeout(finish,240);
 }};
$("close").onclick=()=>$("dialog").close();
$("rules").onclick=()=>modal("Правила экспедиции",'<ol><li>Введите названия команд. Все играют по очереди на одном экране.</li><li>Бросьте кубик. Фишка автоматически переходит на выпавшее число клеток. Если шагов больше, чем осталось до финиша, она останавливается на клетке 42.</li><li>Цвет клетки задаёт тему. '+(deckMode?'Откройте подсвеченную колоду под картой и выберите любую закрытую карточку. Когда колода пуста, можно выбрать другую тему.':'Вопрос выпадает из перемешанной колоды.')+' Сначала ответьте вслух, затем откройте ответ и отметьте результат.</li><li>За верный ответ команда получает балл и отмечает тему в своей коллекции. При ошибке фишка возвращается туда, откуда команда бросала кубик. '+(deckMode?'После любого ответа карточка выбывает для всех команд до конца партии. Если все 64 карты сыграны, подсчитываются итоги.':'Карточка уходит вниз колоды.')+'</li><li>На клетках 11 и 32 за верный ответ фишка проходит ещё одну клетку без второго вопроса.</li><li>Когда кто-то верно отвечает на клетке 42, остальные доигрывают круг. Побеждает команда, собравшая больше разных тем. При равенстве сравните баллы. Если равны и они, объявляется ничья.</li></ol><details><summary>Фотографии карточек и их авторы</summary><pre>'+esc(atlas.credits)+'</pre></details>');
$("zoom").onclick=()=>modal("Карта экспедиции",'<div class="scrollmap"><div class="map"><img alt="Увеличенная игровая карта" src="'+atlas.board+'">'+tokenHTML()+'</div></div>',true);
$("board").src=atlas.board;$("legend").innerHTML=atlas.themes.map((_,i)=>key(i)).join("");
if(g?.phase==="move")drawForRoll();else render();
