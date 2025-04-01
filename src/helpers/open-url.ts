import { exec } from 'child_process';

export function openBrowser(url: string) {
  let command = '';
  if (process.platform === 'win32') {
    command = `start ${url}`;
  } else if (process.platform === 'darwin') {
    command = `open ${url}`;
  } else {
    command = `xdg-open ${url}`;
  }
  exec(command, (err) => {
    if (err) {
      console.error('Ошибка при открытии браузера:', err);
    }
  });
}
