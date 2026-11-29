const dialog=document.querySelector('#phone-dialog');
const screen=document.querySelector('#phone-screen');
const title=document.querySelector('#phone-title');
const back=document.querySelector('#phone-back');

const contacts=[
  {id:'mara',name:'Mara Chen',role:'West Cove neighbor',email:'mara@westcove.city',number:'555-0101',
    greeting:'Hey! If you’re coming by West Cove, take Lookout Street. The garage next to your place is open.'},
  {id:'market',name:'Mercer Market',role:'Neighborhood grocery',email:'hello@mercer.city',number:'555-0142',
    greeting:'Thanks for calling Mercer Market. The storefront is on Mercer Street, just off Market Avenue.'},
  {id:'desk',name:'Harborline Visitor Desk',role:'City information',email:'desk@harbor.city',number:'555-0180',
    greeting:'You’ve reached the Harborline visitor desk. Our city directory has directions to the waterfront, the gardens, and downtown.'}
];
const starterMail=[
  {id:'welcome',from:'desk@harbor.city',subject:'Welcome to Harborline',
    body:'Welcome to the city. Open the web browser on your phone for a directory of places to visit. You can set a GPS route from any listing.',unread:true},
  {id:'garage',from:'mara@westcove.city',subject:'Your garage on Lookout Street',
    body:'The garage next to your house is ready. Follow the gold house icon on your map and pull straight in from Lookout Street. See you around West Cove!',unread:true}
];
const sites=[
  {host:'harbor.city',name:'Harborline City Guide',copy:'Find places to visit and set a GPS route through the city.',
    links:['Mercer Market','Juniper Gardens','Cobalt Towers','Pier Plaza','Harbor Exchange','Lookout Hotel','Aurum Motor Gallery']},
  {host:'mercer.city',name:'Mercer Market',copy:'Fresh produce and pantry staples on Mercer Street, near Market Avenue.',
    links:['Mercer Market']},
  {host:'westcove.city',name:'West Cove Neighborhood',copy:'The southwest side of Harborline is home to quiet streets, cottage gardens, and the Lookout Street waterfront.',
    links:['My House','Juniper Gardens']}
];
const appNames={home:'Phone',web:'Web Browser',contacts:'Contacts',email:'Email',dial:'Phone'};
const storeKey='harborline-phone-mail-v1';
let inbox=starterMail.map(message=>({...message}));
let sent=[];
try {
  const data=JSON.parse(localStorage.getItem(storeKey));
  if(data&&Array.isArray(data.inbox)&&Array.isArray(data.sent)) {
    inbox=data.inbox;
    sent=data.sent;
  }
} catch {}

let app='home', contact=null, emailView='inbox', messageId=null, notice='';
let dialValue='', call=null, callTimer=0;
const webHistory=['harbor.city'];
const registryAddress='registry.harbor.city';
let pageIndex=0;
let registryInput='',registryCar=null,registryError=false;
let whenOpen, whenClose, routeTo, vehicleRegistry;

function saveMail() {
  try {localStorage.setItem(storeKey,JSON.stringify({inbox,sent}));} catch {}
}

const escapeText=value=>String(value??'').replace(/[&<>"']/g,char=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[char]);
const initials=name=>name.split(' ').slice(0,2).map(part=>part[0]).join('');
const findContact=id=>contacts.find(person=>person.id===id);
const byAddress=address=>contacts.find(person=>person.email===address);
const addressName=address=>byAddress(address)?.name??address;
const phoneDigits=value=>String(value).replace(/[^0-9*#]/g,'');
const numberContact=value=>contacts.find(person=>phoneDigits(person.number)===phoneDigits(value));
const action=(what,label,style='')=>'<button type="button" class="phone-action '+style+'" data-action="'+what+'">'+label+'</button>';
const row=(what,heading,detail,badge='',value='')=>
  '<button type="button" class="phone-row" data-action="'+what+'" data-value="'+escapeText(value)+'">'+badge+
  '<span><strong>'+escapeText(heading)+'</strong><small>'+escapeText(detail)+'</small></span></button>';

function homeScreen() {
  const unread=inbox.filter(message=>message.unread).length;
  const cards=[
    ['web','◎','Web Browser','City sites and directions'],
    ['contacts','☷','Contacts',contacts.length+' saved contacts'],
    ['email','✉','Email',unread?unread+' unread':'Inbox and sent mail'],
    ['dial','☎','Phone','Dial a number']
  ];
  return '<div class="phone-app-grid">'+cards.map(([id,icon,name,detail])=>
    '<button class="phone-app" type="button" data-action="app" data-value="'+id+'"><span class="phone-app-icon" aria-hidden="true">'+icon+'</span>'+
    name+'<small>'+detail+'</small></button>'
  ).join('')+'</div>';
}

function webScreen() {
  const address=webHistory[pageIndex];
  const current=sites.find(site=>site.host===address);
  const navigation='<form class="phone-toolbar" data-form="web">'+
    '<button type="button" class="phone-action" data-action="web-back" aria-label="Browser back" '+(pageIndex===0?'disabled':'')+'>‹</button>'+
    '<button type="button" class="phone-action" data-action="web-forward" aria-label="Browser forward" '+(pageIndex===webHistory.length-1?'disabled':'')+'>›</button>'+
    '<input class="phone-input" name="address" aria-label="Address or search" value="'+escapeText(address)+'" maxlength="100" placeholder="Search Harborline" required>'+
    '<button class="phone-action primary" type="submit">Go</button></form>';
  if(address===registryAddress) return navigation+registryScreen();
  const links='<div class="phone-web-links">'+sites.filter(site=>site!==current).map(site=>
    row('web-open',site.name,site.host,'',site.host)
  ).join('')+'</div>';
  if(!current) {
    const matches=[...new Set(sites.flatMap(site=>site.links))].filter(name=>name.toLowerCase().includes(address));
    return navigation+'<article class="phone-card"><h3>Search results</h3>'+
      (matches.length?'':'<p>No matches in the city directory.</p>')+'</article>'+
      '<div class="phone-web-links">'+matches.map(name=>row('route',name,'Show directions','',name)).join('')+'</div>'+links;
  }
  const records=current.host==='harbor.city'?
    '<a class="phone-secret" href="#vehicle-registry" data-action="web-open" data-value="'+registryAddress+'">Vehicle records <span aria-hidden="true">↗</span></a>':'';
  return navigation+'<article class="phone-card phone-web-hero"><h3>'+current.name+'</h3><p>'+current.copy+'</p></article>'+
    '<div class="phone-web-links">'+current.links.map(name=>row('route',name,'Set GPS route','',name)).join('')+'</div>'+links+records;
}

function registryScreen() {
  const lookup='<article class="phone-card registry-search"><h3>Harborline Vehicle Registry</h3>'+
    '<form data-form="registry" class="phone-toolbar"><input class="phone-input registry-plate" name="plate" '+
    'aria-label="License plate" placeholder="HL-2401" value="'+escapeText(registryInput)+'" maxlength="15" '+
    'spellcheck="false" autocomplete="off" autocapitalize="characters" required>'+
    '<button class="phone-action primary" type="submit">Look up</button></form>'+
    (registryError?'<p class="registry-error" role="status">No vehicle found for that plate.</p>':'')+'</article>';
  if(!registryCar) return lookup;
  const record=registryCar.registration;
  const following=vehicleRegistry.isTracking(registryCar);
  const history=record.history.map(event=>
    '<li><small>'+escapeText(event.date)+'</small><strong>'+escapeText(event.label)+'</strong>'+
    '<p>'+escapeText(event.detail)+'</p></li>'
  ).join('');
  return lookup+'<article class="phone-card registry-record"><h3>'+escapeText(record.model)+'</h3>'+
    '<span class="registry-tag">'+escapeText(record.plate)+'</span>'+
    '<div class="registry-owner"><img src="'+escapeText(record.owner.portrait)+'" alt="'+escapeText(record.owner.name)+'">'+
    '<div><small>Registered owner</small><strong>'+escapeText(record.owner.name)+'</strong>'+
    '<small>Purchased '+escapeText(record.purchase)+'</small></div></div>'+
    '<dl class="registry-specs"><div><dt>Paint</dt><dd><i style="background:'+escapeText(record.paint.hex)+'"></i>'+
    escapeText(record.paint.name)+'</dd></div><div><dt>Top speed</dt><dd>'+record.topSpeed+' km/h</dd></div>'+
    '<div><dt>Weight</dt><dd>'+record.mass.toLocaleString()+' kg</dd></div></dl>'+
    action('registry-track',following?'Stop tracking':'Track live location','primary')+
    '<h4>Vehicle history</h4><ol class="registry-history">'+history+'</ol></article>';
}

function contactsScreen() {
  if(!contact) return contacts.map(person=>row('contact',person.name,person.role,
    '<span class="phone-initial" aria-hidden="true">'+initials(person.name)+'</span>',person.id)).join('');
  return '<article class="phone-card"><h3>'+contact.name+'</h3><p>'+contact.role+'<br>'+contact.number+'<br>'+contact.email+'</p>'+
    '<div class="phone-toolbar">'+action('contact-call','Call','primary')+action('contact-mail','Email')+'</div></article>';
}

function emailScreen() {
  const controls='<div class="phone-toolbar">'+action('inbox','Inbox',emailView==='inbox'?'primary':'')+
    action('sent','Sent',emailView==='sent'?'primary':'')+action('compose','Compose',emailView==='compose'?'primary':'')+'</div>';
  if(emailView==='compose') {
    const draft=contact?.email??'';
    return controls+'<form class="phone-form" data-form="mail">'+
      '<label>To<select class="phone-input" name="to" required><option value="">Choose a contact</option>'+
      contacts.map(person=>'<option value="'+person.email+'" '+(draft===person.email?'selected':'')+'>'+person.name+'</option>').join('')+
      '</select></label><label>Subject<input class="phone-input" name="subject" maxlength="75" required></label>'+
      '<label>Message<textarea class="phone-input" name="body" maxlength="1000" required></textarea></label>'+
      '<button class="phone-action primary" type="submit">Send</button></form>';
  }
  if(emailView==='message') {
    const message=inbox.concat(sent).find(item=>item.id===messageId);
    return controls+'<article class="phone-card"><h3>'+escapeText(message.subject)+'</h3>'+
      '<small class="phone-muted">'+(message.to?'To '+escapeText(addressName(message.to)):'From '+escapeText(addressName(message.from)))+'</small>'+
      '<p class="phone-mail-body">'+escapeText(message.body)+'</p>'+
      (byAddress(message.from)?action('reply','Reply','primary'):'')+'</article>';
  }
  const messages=emailView==='sent'?sent:inbox;
  return controls+(notice?'<p class="phone-notice" role="status">'+notice+'</p>':'')+
    (messages.length?messages.map(message=>row('message',message.subject,
      addressName(message.to??message.from),message.unread?'<span class="phone-unread" aria-label="Unread"></span>':'',message.id)).join(''):
      '<p class="phone-muted">No sent messages yet.</p>');
}

function dialScreen() {
  if(call) return '<article class="phone-card"><h3>'+escapeText(call.person?.name??call.number)+'</h3>'+
    '<p role="status">'+(call.connected?escapeText(call.person?.greeting??'This number is out of service.'):'Calling…')+'</p>'+
    action('hangup','End call','danger')+'</article>';
  return '<form data-form="dial"><input class="phone-input phone-dial-input" name="number" type="tel" aria-label="Phone number" maxlength="18" value="'+escapeText(dialValue)+'" placeholder="Enter number">'+
    '<div class="phone-keypad">'+Array.from('123456789*0#',digit=>
      '<button class="phone-digit" type="button" data-action="digit" data-value="'+digit+'">'+digit+'</button>'
    ).join('')+'</div><div class="phone-toolbar"><button class="phone-action" type="button" data-action="erase" aria-label="Delete last digit">⌫</button>'+
    '<button class="phone-dial-call" type="submit">Call</button></div></form>';
}

const screens={home:homeScreen,web:webScreen,contacts:contactsScreen,email:emailScreen,dial:dialScreen};
function render() {
  title.textContent=appNames[app];
  back.hidden=app==='home';
  back.setAttribute('aria-label',app==='contacts'&&contact?'Back to contacts':'Go to phone home');
  screen.innerHTML=screens[app]();
  screen.scrollTop=0;
}

function go(appName) {
  app=appName;
  contact=null;
  notice='';
  if(app==='email') emailView='inbox';
  render();
}

function visit(value) {
  const address=value.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/\/$/,'');
  if(!address||address===webHistory[pageIndex]) return;
  webHistory.splice(pageIndex+1);
  webHistory.push(address);
  pageIndex++;
  render();
}

function dial(number) {
  dialValue=phoneDigits(number);
  if(!dialValue) return;
  call={person:numberContact(dialValue),number,connected:false};
  clearTimeout(callTimer);
  callTimer=setTimeout(()=>{
    if(call) {
      call.connected=true;
      if(phoneOpen()&&app==='dial') render();
    }
  },650);
  app='dial';
  render();
}

function openMessage(id) {
  const message=inbox.concat(sent).find(item=>item.id===id);
  if(!message) return;
  messageId=id;
  message.unread=false;
  emailView='message';
  saveMail();
  render();
}

function setMail(view) {
  contact=null;
  notice='';
  emailView=view;
  render();
}

const actions={
  app:go,
  contact(id){contact=findContact(id);render();},
  'contact-call'(){dial(contact.number);},
  'contact-mail'(){app='email';emailView='compose';render();},
  inbox(){setMail('inbox');},
  sent(){setMail('sent');},
  compose(){setMail('compose');},
  message:openMessage,
  reply(){
    contact=byAddress(inbox.find(message=>message.id===messageId)?.from);
    emailView='compose';
    render();
  },
  'web-open':visit,
  'web-back'(){if(pageIndex>0) {pageIndex--;render();}},
  'web-forward'(){if(pageIndex<webHistory.length-1) {pageIndex++;render();}},
  route(name){routeTo(name);closePhone();},
  'registry-track'(){
    if(!registryCar) return;
    if(vehicleRegistry.isTracking(registryCar)) {
      vehicleRegistry.stop();
      render();
    } else {
      vehicleRegistry.track(registryCar);
      closePhone();
    }
  },
  digit(value){
    const input=screen.querySelector('[name="number"]');
    dialValue=(input.value+value).slice(0,input.maxLength);
    input.value=dialValue;
  },
  erase(){
    const input=screen.querySelector('[name="number"]');
    dialValue=input.value.slice(0,-1);
    input.value=dialValue;
  },
  hangup(){
    clearTimeout(callTimer);
    call=null;
    dialValue='';
    render();
  }
};

export const phoneOpen=()=>dialog.open;
export function openPhone() {
  if(phoneOpen()) return;
  whenOpen();
  document.querySelector('#phone-time').textContent=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(new Date());
  if(app==='dial'&&call) render();
  if(app==='web'&&webHistory[pageIndex]===registryAddress) render();
  dialog.showModal();
}

export function closePhone() {
  if(!phoneOpen()) return;
  const input=screen.querySelector('[name="number"]');
  if(input) dialValue=input.value;
  dialog.close();
  whenClose();
}

export function initPhone(opening,closing,navigate,registry) {
  whenOpen=opening;
  whenClose=closing;
  routeTo=navigate;
  vehicleRegistry=registry;
  document.querySelector('#phone-close').addEventListener('click',closePhone);
  document.querySelector('#phone-home').addEventListener('click',()=>go('home'));
  back.addEventListener('click',()=>{
    if(app==='contacts'&&contact) {
      contact=null;
      render();
    } else go('home');
  });
  dialog.addEventListener('cancel',event=>{
    event.preventDefault();
    closePhone();
  });
  screen.addEventListener('input',event=>{
    if(event.target.name==='number') dialValue=event.target.value;
  });
  screen.addEventListener('click',event=>{
    const button=event.target.closest('[data-action]');
    if(!button) return;
    if(button.matches('a')) event.preventDefault();
    actions[button.dataset.action]?.(button.dataset.value);
  });
  screen.addEventListener('submit',event=>{
    event.preventDefault();
    const form=event.target;
    const fields=new FormData(form);
    if(form.dataset.form==='web') visit(fields.get('address'));
    else if(form.dataset.form==='dial') dial(fields.get('number'));
    else if(form.dataset.form==='registry') {
      registryInput=fields.get('plate').trim().toUpperCase();
      registryCar=vehicleRegistry.lookup(registryInput);
      registryError=registryCar===null;
      render();
    }
    else if(form.dataset.form==='mail') {
      const to=fields.get('to'),subject=fields.get('subject').trim(),body=fields.get('body').trim();
      if(!byAddress(to)||!subject||!body) return;
      sent.unshift({id:'sent-'+Date.now(),to,subject,body});
      saveMail();
      emailView='sent';
      notice='Message sent.';
      render();
    }
  });
  render();
}
