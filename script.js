
const KEY='greengrocer_v2';
let db=loadDB();

function loadDB(){
  try{
    let x=JSON.parse(localStorage.getItem(KEY));
    return x&&Array.isArray(x.stock)&&Array.isArray(x.sales)&&Array.isArray(x.credits)
      ?x:{user:null,stock:[],sales:[],credits:[]};
  }catch{
    return {user:null,stock:[],sales:[],credits:[]};
  }
}

function save(){
  localStorage.setItem(KEY,JSON.stringify(db));
  refresh();
}

const $=id=>document.getElementById(id);
const money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function dateKey(d){
  return new Date(d).toLocaleDateString('en-CA');
}

function toast(s){
  $('toast').textContent=s;
  $('toast').classList.remove('hidden');
  clearTimeout(window.toastTimer);
  window.toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),3500);
}

function register(){
  let name=$('regName').value.trim();
  let mobile=$('regMobile').value.trim();
  let email=$('regEmail').value.trim();

  if(!name){
    $('loginError').textContent='Please enter your full name.';
    return;
  }

  if(!/^\d{10}$/.test(mobile)){
    $('loginError').textContent='Incorrect mobile number. Enter exactly 10 digits.';
    return;
  }

  db.user={name,mobile,email};
  save();
  $('login').classList.add('hidden');
  initUser();
}

function initUser(){
  if(db.user){
    $('login').classList.add('hidden');
    $('profileName').textContent=db.user.name;
    $('avatar').textContent=db.user.name.charAt(0).toUpperCase();
    $('greeting').textContent='Welcome, '+db.user.name.split(' ')[0]+'!';
  }else{
    $('login').classList.remove('hidden');
  }

  $('todayLabel').textContent=new Date().toLocaleDateString('en-IN',{
    weekday:'long',day:'numeric',month:'long',year:'numeric'
  });

  refresh();
}

function go(page,el){
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  $('page-'+page).classList.add('active');

  document.querySelectorAll('.nav button').forEach(b=>{
    b.classList.toggle('active',b.dataset.page===page);
  });

  window.scrollTo({top:0,behavior:'smooth'});
  refresh();
}

function addStock(){
  let name=$('stockName').value.trim();
  let qty=Number($('stockQty').value);
  let cost=Number($('stockCost').value||0);

  if(!name||!Number.isInteger(qty)||qty<=0||cost<0){
    toast('Enter a product name and a valid positive quantity.');
    return;
  }

  let item=db.stock.find(x=>x.name.toLowerCase()===name.toLowerCase());

  if(item){
    item.qty+=qty;
    if(cost>0)item.cost=cost;
  }else{
    db.stock.push({
      id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),
      name,qty,cost
    });
  }

  $('stockName').value=$('stockQty').value=$('stockCost').value='';
  save();
  toast('Stock updated successfully.');
}

function recordSale(productArg,qtyArg,amountArg){
  let name=(productArg??$('saleProduct').value).trim();
  let qty=Number(qtyArg??$('saleQty').value);
  let amount=Number(amountArg??$('saleAmount').value);

  if(!name||!Number.isInteger(qty)||qty<=0||!Number.isFinite(amount)||amount<=0){
    toast('Enter an exact product name, valid quantity and total price.');
    return false;
  }

  let item=db.stock.find(x=>x.name.toLowerCase()===name.toLowerCase());

  if(!item){
    toast('No stock available for “'+name+'”. Add this exact product to Stock first.');
    aiReply('No stock available for '+name+'. I could not find that exact product name in your inventory.');
    return false;
  }

  if(item.qty<qty){
    let msg='Only '+item.qty+' '+item.name+' available in stock. You asked to sell '+qty+'. Sale not recorded.';
    toast(msg);
    aiReply(msg);
    return false;
  }

  let unit=amount/qty;
  item.qty-=qty;

  db.sales.unshift({
    id:Date.now()+Math.random(),
    name:item.name,qty,amount,unit,
    at:new Date().toISOString()
  });

  $('saleProduct').value=$('saleQty').value=$('saleAmount').value='';
  save();

  toast('Sale saved. '+item.name+' stock is now '+item.qty+'.');
  aiReply('Sale recorded: '+qty+' '+item.name+' for '+money(amount)+'. Remaining stock: '+item.qty+'.');

  return true;
}

function renderStock(){
  let rows=db.stock.map(x=>`
    <tr>
      <td><b>${esc(x.name)}</b></td>
      <td>${x.qty}</td>
      <td>${money(x.cost)}</td>
      <td>
        <span class="pill ${x.qty===0?'out':x.qty<=5?'low':''}">
          ${x.qty===0?'Out of stock':x.qty<=5?'Low stock':'In stock'}
        </span>
      </td>
      <td>
        <button class="btn danger" style="padding:6px 9px;font-size:10px"
        onclick="removeStock('${x.id}')">Remove</button>
      </td>
    </tr>
  `).join('');

  $('stockTable').innerHTML=rows||'<tr><td colspan="5" class="empty">No products added yet. Add your first stock item above.</td></tr>';

  $('productList').innerHTML=db.stock.map(x=>
    `<option value="${esc(x.name)}">`
  ).join('');

  renderForecast();
}

function removeStock(id){
  if(!confirm('Remove this product from inventory?'))return;
  db.stock=db.stock.filter(x=>x.id!==id);
  save();
}

function renderSales(){
  let f=$('salesFilter')?.value||'all';
  let now=new Date();

  let list=db.sales.filter(s=>{
    let d=new Date(s.at);
    return f==='all'||
      (f==='today'&&dateKey(d)===dateKey(now))||
      (f==='month'&&d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear());
  });

  $('salesTable').innerHTML=list.map(s=>`
    <tr>
      <td>${new Date(s.at).toLocaleString('en-IN')}</td>
      <td>${esc(s.name)}</td>
      <td>${s.qty}</td>
      <td>${money(s.unit)}</td>
      <td><b>${money(s.amount)}</b></td>
    </tr>
  `).join('')||'<tr><td colspan="5" class="empty">No sales for this period.</td></tr>';
}

function renderForecast(){
  let el=$('forecast');

  if(!db.stock.length){
    el.innerHTML='<div class="forecast-item">Add inventory and record sales to see stock predictions.</div>';
    return;
  }

  let out=db.stock.map(p=>{
    let cutoff=Date.now()-30*86400000;
    let sold=db.sales.filter(s=>
      s.name.toLowerCase()===p.name.toLowerCase()&&
      new Date(s.at).getTime()>=cutoff
    ).reduce((a,s)=>a+s.qty,0);

    let daily=sold/30;
    let days=daily?Math.floor(p.qty/daily):null;

    let advice=p.qty===0?'Out of stock — restock now.':
      daily===0?'No recent sales data — keep monitoring.':
      days<=7?'May run out in about '+days+' days — consider reordering.':
      'Estimated '+days+' days of stock remaining.';

    return `<div class="forecast-item">
      <b>${esc(p.name)} · ${p.qty} left</b>
      ${advice}<br>
      <span class="muted">30-day sales: ${sold} units</span>
    </div>`;
  });

  el.innerHTML=out.join('');
}

function addCredit(){
  let name=$('creditName').value.trim();
  let mobile=$('creditMobile').value.trim();
  let amount=Number($('creditAmount').value);

  if(!name||amount<=0||!Number.isFinite(amount)){
    toast('Enter customer name and a valid amount.');
    return;
  }

  if(mobile&&!/^\d{10}$/.test(mobile)){
    toast('Incorrect mobile number. Enter exactly 10 digits.');
    return;
  }

  db.credits.push({id:Date.now()+Math.random(),name,mobile,amount});

  $('creditName').value=$('creditMobile').value=$('creditAmount').value='';
  save();
  toast('Customer credit added.');
}

function repay(id){
  let c=db.credits.find(x=>x.id===id);
  if(!c)return;

  let amt=Number(prompt('Enter repayment amount. Balance: '+money(c.amount)));
  if(!Number.isFinite(amt)||amt<=0)return;

  if(amt>c.amount){
    toast('Repayment cannot be more than the balance.');
    return;
  }

  c.amount-=amt;
  if(c.amount===0)db.credits=db.credits.filter(x=>x.id!==id);
  save();
}

function renderCredits(){
  $('creditTable').innerHTML=db.credits.map(c=>`
    <tr>
      <td>${esc(c.name)}</td>
      <td>${esc(c.mobile||'—')}</td>
      <td><b>${money(c.amount)}</b></td>
      <td>
        <button class="btn light" style="padding:6px 9px;font-size:10px"
        onclick="repay(${c.id})">Record repayment</button>
      </td>
    </tr>
  `).join('')||'<tr><td colspan="4" class="empty">No customer credit records.</td></tr>';
}

function refresh(){
  let today=dateKey(new Date());
  let todaySales=db.sales.filter(s=>dateKey(s.at)===today);
  let rev=todaySales.reduce((a,s)=>a+s.amount,0);
  let low=db.stock.filter(x=>x.qty<=5).length;
  let credit=db.credits.reduce((a,c)=>a+c.amount,0);

  $('dashToday').textContent=money(rev);
  $('dashSaleCount').textContent=todaySales.length+' transactions';
  $('dashProducts').textContent=db.stock.length;
  $('dashLow').textContent=low;
  $('dashCredit').textContent=money(credit);

  $('recentSales').innerHTML=db.sales.slice(0,5).map(s=>`
    <tr>
      <td>${esc(s.name)}</td>
      <td>${s.qty}</td>
      <td>${money(s.amount)}</td>
      <td>${new Date(s.at).toLocaleTimeString('en-IN',{
        hour:'2-digit',minute:'2-digit'
      })}</td>
    </tr>
  `).join('')||'<tr><td colspan="4" class="empty">Your recent sales will appear here.</td></tr>';

  renderStock();
  renderSales();
  renderCredits();
  renderReports();
}

function renderReports(){
  let total=db.sales.reduce((a,s)=>a+s.amount,0);
  let units=db.sales.reduce((a,s)=>a+s.qty,0);

  $('reportRevenue').textContent=money(total);
  $('reportTransactions').textContent=db.sales.length;
  $('reportUnits').textContent=units;
  $('reportInventory').textContent=db.stock.reduce((a,s)=>a+s.qty,0);

  let days={},months={};

  db.sales.forEach(s=>{
    let d=new Date(s.at);
    let dk=dateKey(d);
    let mk=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');

    (days[dk]??={n:0,v:0});
    days[dk].n++;
    days[dk].v+=s.amount;

    (months[mk]??={n:0,v:0});
    months[mk].n++;
    months[mk].v+=s.amount;
  });

  $('dailyReport').innerHTML=Object.entries(days)
    .sort((a,b)=>b[0].localeCompare(a[0]))
    .map(([d,x])=>`<tr><td>${d}</td><td>${x.n}</td><td>${money(x.v)}</td></tr>`)
    .join('')||'<tr><td colspan="3" class="empty">No sales yet.</td></tr>';

  $('monthlyReport').innerHTML=Object.entries(months)
    .sort((a,b)=>b[0].localeCompare(a[0]))
    .map(([m,x])=>`<tr><td>${m}</td><td>${x.n}</td><td>${money(x.v)}</td></tr>`)
    .join('')||'<tr><td colspan="3" class="empty">No sales yet.</td></tr>';
}

function aiReply(s){
  let b=document.createElement('div');
  b.className='bubble';
  b.textContent=s;
  $('chatLog').appendChild(b);
  $('chatLog').scrollTop=$('chatLog').scrollHeight;
}

function userBubble(s){
  let b=document.createElement('div');
  b.className='bubble user';
  b.textContent=s;
  $('chatLog').appendChild(b);
  $('chatLog').scrollTop=$('chatLog').scrollHeight;
}

function sendAI(){
  let s=$('aiInput').value.trim();
  if(!s)return;
  $('aiInput').value='';
  userBubble(s);
  handleAI(s);
}

function handleAI(raw){
  let s=raw.trim();
  let l=s.toLowerCase();

  let routes=[
    ['dashboard',['dashboard','home','overview']],
    ['sales',['sales','sale','daily sales','monthly sales','transactions']],
    ['stock',['stock','inventory','products','prediction','predict stock']],
    ['udhaar',['udhaar','credit','customer credit']],
    ['reports',['report','revenue','business report']]
  ];

  for(let [p,words] of routes){
    if(words.some(w=>l==='open '+w||l==='show '+w||l==='go to '+w||l===w||l.includes('open '+w))){
      go(p);
      aiReply('Opening '+p+'.');
      return;
    }
  }

  let sale=l.match(/^(?:sell|sold|record sale(?: of)?)\s+(\d+)\s+(.+?)\s+for\s+(?:₹|rs\.?\s*)?([\d,]+(?:\.\d{1,2})?)$/i);

  if(sale){
    recordSale(sale[2],Number(sale[1]),Number(sale[3].replace(/,/g,'')));
    return;
  }

  let stockQ=l.match(/(?:how many|quantity of|check stock of|stock of)\s+(.+?)(?:\s+(?:are left|left|available))?\??$/i);

  if(stockQ){
    let n=stockQ[1].trim();
    let p=db.stock.find(x=>x.name.toLowerCase()===n.toLowerCase());
    aiReply(p?p.name+': '+p.qty+' units available.':'No stock available for “'+n+'”. No exact matching product was found.');
    return;
  }

  if(l.includes('today')&&l.includes('sale')){
    let a=db.sales.filter(x=>dateKey(x.at)===dateKey(new Date()));
    let v=a.reduce((n,x)=>n+x.amount,0);
    aiReply('Today: '+a.length+' transactions, total sales '+money(v)+'.');
    go('sales');
    $('salesFilter').value='today';
    renderSales();
    return;
  }

  if(l.includes('low stock')){
    let a=db.stock.filter(x=>x.qty<=5);
    aiReply(a.length?a.map(x=>x.name+' ('+x.qty+')').join(', '):'No low-stock products right now.');
    go('stock');
    return;
  }

  if(l.includes('predict')){
    go('stock');
    aiReply('I have opened Stock Prediction. It uses your last 30 days of recorded sales and current inventory.');
    return;
  }

  aiReply('I can open Dashboard, Sales, Stock, Udhaar or Reports; check exact stock names; record a sale using “sell 2 rice for 120”; or show today’s sales. Try one of these commands.');
}

function listenAI(){
  let SR=window.SpeechRecognition||window.webkitSpeechRecognition;

  if(!SR){
    toast('Voice recognition is not supported in this browser. Try Chrome.');
    return;
  }

  let r=new SR();
  r.lang='en-IN';
  r.interimResults=false;
  r.onstart=()=>toast('Listening… speak your command.');
  r.onerror=e=>toast(ggSpeechError(e.error)||'Listening stopped.');
  r.onresult=e=>{
    let t=e.results[0][0].transcript;
    $('aiInput').value=t;
    sendAI();
  };
  r.start();
}

function exportCSV(type){
  let rows=type==='stock'
    ?[['Product','Quantity','Unit cost'],...db.stock.map(x=>[x.name,x.qty,x.cost])]
    :[['Date time','Product','Quantity','Unit price','Total'],...db.sales.map(x=>[
      new Date(x.at).toLocaleString(),x.name,x.qty,x.unit,x.amount
    ])];

  let csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n');
  let url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  let a=document.createElement('a');
  a.href=url;
  a.download='greengrocer-'+type+'.csv';
  a.click();
  URL.revokeObjectURL(url);
}

/* =========================================
   GREEN GROCER - INDIVIDUAL FIELD MICROPHONES
========================================= */

const GGRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
let ggActiveRecognition=null;
let ggActiveButton=null;
let ggStartPending=false;

function ggSpeakPrompt(text,done){
  if(!('speechSynthesis' in window)){
    done();
    return;
  }

  window.speechSynthesis.cancel();

  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang='en-IN';
  utterance.rate=0.95;
  utterance.onend=done;
  utterance.onerror=done;

  window.speechSynthesis.speak(utterance);
}

function ggSpeechError(code){
  const errors={
    'not-allowed':'Microphone permission is blocked. Allow microphone access for this website in Chrome.',
    'service-not-allowed':'Chrome speech recognition service is unavailable. Try again or use another network.',
    'no-speech':'I could not hear you. Speak clearly near the microphone and try again.',
    'audio-capture':'No working microphone was found. Check your computer microphone input.',
    'network':'Speech recognition network error. Check your internet connection.',
    'aborted':''
  };

  return errors[code]||('Voice recognition error: '+code);
}

function ggNumberFromSpeech(text){
  const raw=String(text||'').trim().toLowerCase();
  const digits=raw.replace(/,/g,'').match(/\d+(?:\.\d+)?/);

  if(digits)return digits[0];

  const map={
    zero:'0',oh:'0',one:'1',two:'2',to:'2',too:'2',three:'3',
    four:'4',for:'4',five:'5',six:'6',seven:'7',eight:'8',nine:'9',
    ten:'10',eleven:'11',twelve:'12',thirteen:'13',fourteen:'14',
    fifteen:'15',sixteen:'16',seventeen:'17',eighteen:'18',nineteen:'19',
    twenty:'20',thirty:'30',forty:'40',fifty:'50',sixty:'60',
    seventy:'70',eighty:'80',ninety:'90'
  };

  const words=raw.replace(/[^a-z\s-]/g,' ').split(/\s+/).filter(Boolean);

  if(words.length===1&&map[words[0]])return map[words[0]];

  let total=0,current=0,found=false;

  const small={
    zero:0,oh:0,one:1,two:2,to:2,too:2,three:3,four:4,for:4,
    five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,
    twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,
    seventeen:17,eighteen:18,nineteen:19
  };

  const tens={
    twenty:20,thirty:30,forty:40,fifty:50,
    sixty:60,seventy:70,eighty:80,ninety:90
  };

  words.forEach(word=>{
    if(small[word]!==undefined){
      current+=small[word];
      found=true;
    }else if(tens[word]!==undefined){
      current+=tens[word];
      found=true;
    }else if(word==='hundred'){
      current=(current||1)*100;
      found=true;
    }else if(word==='thousand'){
      total+=(current||1)*1000;
      current=0;
      found=true;
    }
  });

  return found?String(total+current):'';
}

function ggStartFieldMic(input,button,label){
  if(!GGRecognition){
    toast('Voice input requires Google Chrome.');
    return;
  }

  if(!window.isSecureContext){
    toast('Open GreenGrocer through its HTTPS website to use the microphone.');
    return;
  }

  if(ggStartPending)return;

  if(ggActiveRecognition){
    try{ggActiveRecognition.abort();}catch(_){}
  }

  ggStartPending=true;
  ggActiveButton=button;
  button.disabled=true;
  button.textContent='…';

  const recognition=new GGRecognition();
  ggActiveRecognition=recognition;

  recognition.lang='en-IN';
  recognition.continuous=false;
  recognition.interimResults=false;
  recognition.maxAlternatives=1;

  let startRequested=false;
  let ended=false;

  const reset=()=>{
    if(ended)return;
    ended=true;
    ggStartPending=false;

    if(ggActiveRecognition===recognition)ggActiveRecognition=null;
    if(ggActiveButton===button)ggActiveButton=null;

    button.disabled=false;
    button.textContent='🎙';
    button.classList.remove('gg-listening');
  };

  recognition.onstart=()=>{
    ggStartPending=false;
    button.textContent='🔴';
    button.classList.add('gg-listening');
    toast('Listening for '+label+'…');
  };

  recognition.onresult=event=>{
    const spoken=String(event.results?.[0]?.[0]?.transcript||'').trim();

    if(!spoken){
      toast('I could not hear anything. Please try again.');
      return;
    }

    if(input.type==='number'){
      const number=ggNumberFromSpeech(spoken);

      if(!number){
        toast('I heard "'+spoken+'" but could not understand the number.');
        return;
      }

      input.value=number;
    }else if(input.type==='tel'){
      const digits=spoken.replace(/\D/g,'');

      if(!digits){
        toast('Please say the phone number digits clearly.');
        return;
      }

      input.value=digits.slice(0,Number(input.maxLength)>0?Number(input.maxLength):20);
    }else{
      input.value=spoken;
    }

    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
    input.focus();

    toast(label.charAt(0).toUpperCase()+label.slice(1)+' added: '+input.value);
  };

  recognition.onerror=event=>{
    const message=ggSpeechError(event.error);
    if(message)toast(message);
    reset();
  };

  recognition.onend=reset;

  const start=()=>{
    if(ended||startRequested||ggActiveRecognition!==recognition)return;

    startRequested=true;

    try{
      recognition.start();
    }catch(_){
      reset();
      toast('Could not start the microphone. Click it again.');
    }
  };

  ggSpeakPrompt('Please say '+label,start);

  if('speechSynthesis' in window)setTimeout(start,3500);
}

function ggAddFieldMic(id,label){
  const input=$(id);

  if(!input||input.dataset.ggMicAdded)return;

  input.dataset.ggMicAdded='1';

  const wrapper=document.createElement('div');
  wrapper.className='gg-mic-wrap';

  input.parentNode.insertBefore(wrapper,input);
  wrapper.appendChild(input);

  const button=document.createElement('button');
  button.type='button';
  button.className='gg-field-mic';
  button.textContent='🎙';
  button.title='Speak '+label;
  button.setAttribute('aria-label','Speak '+label);

  button.addEventListener('click',()=>{
    ggStartFieldMic(input,button,label);
  });

  wrapper.appendChild(button);
}

function installGreenGrocerFieldMics(){
  [
    ['saleProduct','product name'],
    ['saleQty','quantity'],
    ['saleAmount','total selling price'],

    ['stockName','product name'],
    ['stockQty','quantity'],
    ['stockCost','cost per unit'],

    ['creditName','customer name'],
    ['creditMobile','mobile number'],
    ['creditAmount','credit amount'],

    ['supplierName','supplier name'],
    ['supplierProduct','product name'],
    ['supplierQuantity','quantity'],
    ['supplierUnitPrice','purchase price']
  ].forEach(([id,label])=>ggAddFieldMic(id,label));
}

const ggMicStyle=document.createElement('style');

ggMicStyle.textContent=`
.gg-mic-wrap{
  display:flex;
  align-items:center;
  gap:7px;
  width:100%;
}
.gg-mic-wrap>input{
  flex:1;
  min-width:0;
  width:100%;
}
.gg-field-mic{
  flex:0 0 42px;
  width:42px;
  height:42px;
  border:1px solid #d8e6da;
  border-radius:10px;
  background:#f6e4e8;
  color:#456b58;
  font-size:19px;
  display:grid;
  place-items:center;
  cursor:pointer;
}
.gg-field-mic:hover{
  background:#edf4ed;
}
.gg-field-mic:disabled{
  opacity:.65;
  cursor:wait;
}
.gg-field-mic.gg-listening{
  background:#ffe5e5;
  border-color:#d66;
}
`;

document.head.appendChild(ggMicStyle);

installGreenGrocerFieldMics();
initUser();
