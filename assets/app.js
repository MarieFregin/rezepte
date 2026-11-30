(function(){
  var key='rezepte:'+location.pathname;
  function load(){try{return JSON.parse(localStorage.getItem(key))||{}}catch(e){return {}}}
  function save(s){try{localStorage.setItem(key,JSON.stringify(s))}catch(e){}}
  var st=load();st.i=st.i||[];st.s=st.s||[];
  var boxes=document.querySelectorAll('ul.check input');
  boxes.forEach(function(b,i){b.checked=st.i.indexOf(i)>-1;b.addEventListener('change',function(){
    st.i=[];boxes.forEach(function(x,j){if(x.checked)st.i.push(j)});save(st);});});
  var steps=document.querySelectorAll('ol.steps li');
  function mark(){var cur=false;steps.forEach(function(li,i){var d=st.s.indexOf(i)>-1;li.classList.toggle('done',d);
    li.classList.toggle('current',!d&&!cur);if(!d&&!cur)cur=true;li.setAttribute('aria-checked',d)});}
  steps.forEach(function(li,i){li.setAttribute('role','checkbox');li.tabIndex=0;
    function t(){var k=st.s.indexOf(i);if(k>-1)st.s.splice(k,1);else st.s.push(i);save(st);mark();}
    li.addEventListener('click',function(e){if(e.target.closest('a'))return;t();});
    li.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Enter'){e.preventDefault();t();}});});
  mark();
  var r=document.getElementById('reset');
  if(r)r.addEventListener('click',function(){st={i:[],s:[]};save(st);boxes.forEach(function(b){b.checked=false});mark();});
  var p=document.getElementById('print');if(p)p.addEventListener('click',function(){window.print()});
  var w=document.getElementById('wake'),lock=null;
  if(w){if(!('wakeLock' in navigator)){w.hidden=true}else{
    w.addEventListener('click',async function(){
      if(lock){lock.release();lock=null;w.setAttribute('aria-pressed','false');return}
      try{lock=await navigator.wakeLock.request('screen');w.setAttribute('aria-pressed','true');
        lock.addEventListener('release',function(){lock=null;w.setAttribute('aria-pressed','false')});}catch(e){}});
    document.addEventListener('visibilitychange',async function(){
      if(w.getAttribute('aria-pressed')==='true'&&!lock&&document.visibilityState==='visible'){try{lock=await navigator.wakeLock.request('screen')}catch(e){}}});}}
})();
