import { spawn } from 'node:child_process';

export function browserCommand(url: string, platform: NodeJS.Platform = process.platform) {
  if (platform === 'darwin') return { file: 'open', args: [url] };
  if (platform === 'linux') return { file: 'xdg-open', args: [url] };
  if (platform === 'win32') return { file: 'rundll32.exe', args: ['url.dll,FileProtocolHandler', url] };
  throw new Error(`Unsupported browser-opening platform: ${platform}`);
}

export async function openBrowser(url: string): Promise<void> {
  const { file, args } = browserCommand(url);
  await new Promise<void>((resolve, reject) => {
    const child = spawn(file, args, { stdio: 'ignore', windowsHide: true, shell: false });
    const timer = setTimeout(() => {
      child.kill(); reject(new Error('Browser opener timed out'));
    }, 5_000);
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`Browser opener exited with status ${code}`));
    });
  });
}
