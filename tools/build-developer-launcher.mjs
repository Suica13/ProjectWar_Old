import {execFileSync} from 'node:child_process';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
execFileSync('C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe',['/nologo','/target:winexe','/r:System.Windows.Forms.dll','/out:'+path.join(root,'ProjectWar-Developer.exe'),path.join(root,'tools/DeveloperLauncher.cs')],{stdio:'inherit'});
