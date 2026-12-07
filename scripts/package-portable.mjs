import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const root = process.cwd();
const electronDist = path.join(root, 'node_modules', 'electron', 'dist');
const outDir = path.join(root, 'release', 'MouseSense_便携版');
const runtimeDir = path.join(outDir, 'runtime');
const appDir = path.join(runtimeDir, 'resources', 'app');

if (!fs.existsSync(path.join(electronDist, 'electron.exe'))) {
  throw new Error('Electron runtime missing at ' + electronDist);
}

console.log('Assembling clean portable offline package at:', outDir);
if (fs.existsSync(outDir)) {
  fs.rmSync(outDir, { recursive: true, force: true });
}
fs.mkdirSync(runtimeDir, { recursive: true });

// Copy Electron runtime into runtime/
fs.cpSync(electronDist, runtimeDir, { recursive: true });

// Rename electron.exe -> MouseSenseCore.exe
fs.renameSync(path.join(runtimeDir, 'electron.exe'), path.join(runtimeDir, 'MouseSenseCore.exe'));

// Remove default_app.asar so Electron boots resources/app
const defaultAsar = path.join(runtimeDir, 'resources', 'default_app.asar');
if (fs.existsSync(defaultAsar)) {
  fs.rmSync(defaultAsar, { force: true });
}

// Copy built app files into runtime/resources/app
fs.mkdirSync(appDir, { recursive: true });
fs.cpSync(path.join(root, 'dist'), path.join(appDir, 'dist'), { recursive: true });
fs.cpSync(path.join(root, 'dist-electron'), path.join(appDir, 'dist-electron'), { recursive: true });

// Write minimal package.json for runtime
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8'));
const runtimePkg = {
  name: pkg.name,
  version: pkg.version,
  description: pkg.description,
  main: 'dist-electron/main.js',
};
fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify(runtimePkg, null, 2), 'utf-8');

// Compile silent GUI launcher (no console flash) using built-in .NET csc.exe
const cscPath = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
if (!fs.existsSync(cscPath)) {
  throw new Error('Built-in .NET csc.exe not found at ' + cscPath);
}

const launcherCs = `using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

class Program {
  [STAThread]
  static void Main() {
    string baseDir = AppDomain.CurrentDomain.BaseDirectory;
    string[] candidates = new string[] {
      Path.Combine(baseDir, "runtime", "MouseSenseCore.exe"),
      Path.Combine(baseDir, "release", "MouseSense_便携版", "runtime", "MouseSenseCore.exe"),
      Path.Combine(baseDir, "release", "MouseSense-win32-x64", "MouseSense.exe")
    };
    foreach (string p in candidates) {
      if (File.Exists(p)) {
        ProcessStartInfo psi = new ProcessStartInfo(p);
        psi.WorkingDirectory = Path.GetDirectoryName(p);
        psi.UseShellExecute = false;
        Process.Start(psi);
        return;
      }
    }
    MessageBox.Show(
      "未找到 MouseSense 核心运行库（runtime\\\\MouseSenseCore.exe），请确认不要把启动器单独拖出文件夹运行。",
      "MouseSense 启动提示",
      MessageBoxButtons.OK,
      MessageBoxIcon.Warning
    );
  }
}
`;

const tempCsPath = path.join(root, 'release', '_launcher_tmp.cs');
const launcherOutPath = path.join(outDir, '双击启动_MouseSense.exe');
fs.writeFileSync(tempCsPath, '\uFEFF' + launcherCs, 'utf-8');

execFileSync(
  cscPath,
  [
    '/nologo',
    '/codepage:65001',
    '/target:winexe',
    '/optimize+',
    '/r:System.Windows.Forms.dll',
    `/out:${launcherOutPath}`,
    tempCsPath,
  ],
  { stdio: 'inherit' }
);
fs.rmSync(tempCsPath, { force: true });

// Clean up legacy scattered release directory if present
const legacyDir = path.join(root, 'release', 'MouseSense-win32-x64');
if (fs.existsSync(legacyDir)) {
  fs.rmSync(legacyDir, { recursive: true, force: true });
}

// Also copy launcher to project root for immediate visibility
const rootLauncherPath = path.join(root, '双击启动_MouseSense.exe');
fs.copyFileSync(launcherOutPath, rootLauncherPath);

// Write simple Chinese usage instructions
const readmeTxt = [
  '==================================================',
  '  MouseSense — PUBG 离线鼠标灵敏度推荐器（便携版）',
  '==================================================',
  '',
  '【使用步骤】',
  '1. 直接双击本文件夹中的「双击启动_MouseSense.exe」即可打开软件，无需安装、完全离线运行。',
  '2. 如需发给朋友使用，请把整个「MouseSense_便携版」文件夹一起压缩发送，不要只单独拖出 exe 文件。',
  '3. 开始测试前，请先确认 Windows 鼠标设置中的「提高指针精确度」已关闭（FPS 玩家通常默认关闭）。',
  '',
  '【说明】',
  '- runtime 文件夹为软件运行库，请勿删除或移动其中的文件。',
].join('\r\n');
fs.writeFileSync(path.join(outDir, '使用说明（必看）.txt'), readmeTxt, 'utf-8');

console.log('Clean portable build ready:', launcherOutPath);
console.log('Root launcher updated:', rootLauncherPath);
