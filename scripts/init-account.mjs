// Run locally. Transfer only account.json to the protected server data directory.
import {randomBytes} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {makeAccount} from './account.mjs';

if(!process.argv[2])throw Error('Pass an empty private directory outside the repository');
const output=resolve(process.argv[2]);
await mkdir(output,{recursive:true,mode:0o700});
const password=randomBytes(21).toString('base64url');
const account=await makeAccount(password);
const options={mode:0o600,flag:'wx'};
await writeFile(join(output,'account.json'),JSON.stringify(account),options);
await writeFile(join(output,'login.txt'),[
  'https://xiaodu.zidutax.com/account/login',account.username,password,'',
  '上方依次为登录地址、账号和初始密码。登录后点击侧栏底部的“修改密码”，更新后请删除本文件。'
].join('\n'),options);
