"use strict";
let accountState={username:null,available:location.protocol!=="file:"};
let accountMode="login";
function renderAccount(){
 const a=accountState,active=Boolean(a.username);
 $("#view-account").innerHTML='<div class="page-intro"><h2>'+(active?'Your saved space.':'Your profile, on your terms.')+'</h2><p>All challenges and results are available without an account. Sign in only if you want a separate, saved profile.</p></div><div class="account-grid"><div class="card account-card">'+(!a.available?'<h3>Guest mode</h3><p>This standalone version saves sessions in your browser when storage is supported. No password or email is needed. Account sign-in is available in the local server version.</p><button class="button primary" data-go="profile">Continue as guest →</button>':active?'<h3>Signed in as '+esc(a.username)+'</h3><p>Your sessions are separated from guest and other account sessions on this server. You can sign out at any time.</p><button class="button primary" data-go="profile">Go to my profile →</button><button class="button secondary" id="account-logout">Sign out</button>':'<div class="account-mode"><button class="button secondary '+(accountMode==="login"?'selected':'')+'" data-account-mode="login">Sign in</button><button class="button secondary '+(accountMode==="register"?'selected':'')+'" data-account-mode="register">Create account</button></div><form id="account-form"><label for="account-user">Username</label><input id="account-user" autocomplete="username" maxlength="24" required minlength="3" pattern="[A-Za-z0-9_]{3,24}" placeholder="Choose a username"><label for="account-password">Password</label><input id="account-password" type="password" autocomplete="'+(accountMode==="register"?'new-password':'current-password')+'" required minlength="10" maxlength="128" placeholder="At least 10 characters">'+(accountMode==="register"?'<label class="check"><input type="checkbox" id="account-migrate"> Move my current guest results into this account</label>':'')+'<button class="button primary" type="submit">'+(accountMode==="register"?'Create optional account':'Sign in')+'</button><p id="account-message" aria-live="polite"></p></form><button class="link-button" data-go="experiments">No thanks, keep exploring as a guest →</button>')+'</div><div class="card account-benefits"><h3>What stays yours</h3><p>Build your profile, keep a history of your challenges, and unlock completion rewards over time.</p><ul><li>Guest access remains free and open.</li><li>No email is required for an account.</li><li>Reports can be downloaded without signing in.</li><li>This prototype is designed for local use, not a public authentication service.</li></ul></div></div>';
 const top=$("#account-indicator");if(top)top.textContent=active?a.username:"Sign in (optional)";
}
async function refreshAccount(){if(accountState.available){try{accountState=await api("/api/account")}catch{accountState={username:null,available:false}}}renderAccount()}
document.addEventListener("click",async e=>{
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.accountMode){accountMode=b.dataset.accountMode;renderAccount();return}
 if(b.id==="account-logout"){try{await api("/api/logout",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});sessions=[];profileGroup="";profileName="";await refreshAccount();await loadSessions();show("profile");notify("You are now exploring as a guest.")}catch(e){notify("Could not sign out.")}}
});
document.addEventListener("submit",async e=>{
 if(e.target.id!=="account-form")return;e.preventDefault();
 const form=e.target,submit=form.querySelector('button[type="submit"]'),msg=$("#account-message");
 const username=$("#account-user").value.trim(),password=$("#account-password").value,migrate=$("#account-migrate")?.checked===true;
 submit.disabled=true;msg.textContent="Please wait…";
 try{
  await api(accountMode==="register"?"/api/register":"/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password,...(accountMode==="register"?{migrate}:{})})});
  sessions=[];profileGroup="";profileName="";await refreshAccount();await loadSessions();show("profile");notify("Your saved profile is ready.");
 }catch(e){msg.textContent=e.message;submit.disabled=false}
});
