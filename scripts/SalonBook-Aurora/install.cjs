const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),readline=require('node:readline/promises');
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const isProject=dir=>dir&&fs.existsSync(path.join(dir,'package.json'))&&fs.existsSync(path.join(dir,'src','App.tsx'));
(async()=>{
 let root=process.argv[2];
 if(!root)root=[process.cwd(),__dirname,path.dirname(__dirname)].find(isProject);
 if(!root&&process.platform==='win32'){
  const result=require('node:child_process').spawnSync('powershell.exe',['-NoProfile','-STA','-Command',"Add-Type -AssemblyName System.Windows.Forms; $picker=New-Object System.Windows.Forms.FolderBrowserDialog; $picker.Description='SalonBook: package.json olan layihe qovlugunu secin'; if($picker.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){[Console]::Write($picker.SelectedPath)}"],{encoding:'utf8'});
  root=result.stdout?.trim();
  if(!root)throw Error('Qovluq secilmedi. Yeniden acib SalonBook layihe qovlugunu secin.');
 }
 if(!root){const rl=readline.createInterface({input:process.stdin,output:process.stdout});root=(await rl.question('SalonBook qovlugunun tam yolunu daxil edin: ')).trim().replace(/^"|"$/g,'');rl.close();}
 root=path.resolve(root||'.');if(!isProject(root))throw Error('SalonBook qovlugu tapilmadi. package.json olan qovlugu secin.');
 const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));if(!pkg.dependencies?.react||!pkg.dependencies?.motion)throw Error('Bu paket React + motion olan SalonBook ucundur.');
 const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'manifest.json'),'utf8'));const changes=[];
 for(const entry of manifest){
  const target=path.resolve(root,entry.file);if(!target.startsWith(root+path.sep)||!(entry.file.startsWith('src/')||entry.file==='index.html'||entry.file.startsWith('public/fonts/')))throw Error('Etibarsiz fayl yolu.');
  const data=fs.readFileSync(path.join(__dirname,'payload',entry.file+'.payload'));if(hash(data)!==entry.sha256)throw Error('Yenileme fayli zedelenib: '+entry.file);
  const old=fs.existsSync(target)?fs.readFileSync(target):null;if(old&&hash(old)===entry.sha256)continue;
  if((old&&!entry.acceptedBefore.includes(hash(old)))||(!old&&entry.acceptedBefore.length))throw Error('Bu faylda ferqli yerli deyisiklik var. Hec ne evez edilmedi: '+entry.file);
  changes.push({file:entry.file,target,data,old});
 }
 if(!changes.length){console.log('Aurora gorunusu artiq qurasdirilib.');return;}
 const backup=path.join(root,'salonbook-aurora-backups',new Date().toISOString().replace(/[:.]/g,'-'));
 for(const change of changes)if(change.old){const dest=path.join(backup,change.file+'.bak');fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,change.old);}
 const written=[];
 try{for(const change of changes){fs.mkdirSync(path.dirname(change.target),{recursive:true});fs.writeFileSync(change.target,change.data);written.push(change);}}
 catch(error){for(const change of written){if(change.old)fs.writeFileSync(change.target,change.old);else fs.rmSync(change.target,{force:true});}throw error;}
 console.log('HAZIR: '+changes.length+' fayl yenilendi.');console.log('Evvelki fayllar: '+backup);console.log('.env.local, server, Rules ve melumatlar deyisdirilmedi.');console.log('Indi layihe terminalinda: npm run check, sonra npm run dev.');
})().catch(error=>{console.error('QURASDIRILMADI: '+error.message);process.exitCode=1;});
