import { execFile } from 'child_process';

const GENERIC_NAMES = new Set([
  'hid-compliant mouse',
  'compliant mouse',
  'usb input device',
  'usb 输入设备',
  'usb 人体学输入设备',
  'ps/2 compatible mouse',
  '符合 hid 标准的鼠标',
  'hid 兼容鼠标',
]);

function isGenericOrEmpty(name: string): boolean {
  const clean = name.trim().toLowerCase();
  return clean.length === 0 || GENERIC_NAMES.has(clean);
}

export function detectMouseDevices(): Promise<string[]> {
  if (process.platform !== 'win32') {
    return Promise.resolve([]);
  }
  return new Promise((resolve) => {
    const psCmd = [
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8;',
      '$OutputEncoding = [System.Text.Encoding]::UTF8;',
      '$devs = Get-CimInstance Win32_PointingDevice | Select-Object Name, Description, PNPDeviceID;',
      '$res = @();',
      'foreach ($d in $devs) {',
      '  $id = [string]$d.PNPDeviceID;',
      '  if (-not $id) { continue }',
      '  if ($id -match "^ROOT\\\\" -or $id -match "VIRTUAL") { continue }',
      '  $bus = $null;',
      '  try {',
      '    $reg = Get-ItemProperty -Path ("HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\" + $id) -ErrorAction SilentlyContinue;',
      '    if ($reg.FriendlyName) { $bus = [string]$reg.FriendlyName }',
      '  } catch {}',
      '  $res += [PSCustomObject]@{ Name = [string]$d.Name; Bus = [string]$bus; Id = $id }',
      '}',
      '$res | ConvertTo-Json -Compress',
    ].join(' ');

    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psCmd],
      { timeout: 3500, encoding: 'utf8' },
      (err, stdout) => {
        if (err || !stdout.trim()) {
          resolve([]);
          return;
        }
        try {
          const parsed = JSON.parse(stdout.trim());
          const list: Array<{ Name?: string; Bus?: string; Id?: string }> = Array.isArray(parsed)
            ? parsed
            : [parsed];

          const specificNames: string[] = [];
          let hasPhysicalUsbOrHid = false;

          for (const item of list) {
            const id = String(item?.Id ?? '').toUpperCase();
            if (id.startsWith('USB\\') || id.startsWith('HID\\VID_')) {
              hasPhysicalUsbOrHid = true;
            }
            const busName = String(item?.Bus ?? '').trim();
            const devName = String(item?.Name ?? '').trim();

            if (!isGenericOrEmpty(busName)) {
              specificNames.push(busName);
            } else if (!isGenericOrEmpty(devName)) {
              specificNames.push(devName);
            }
          }

          const uniqueSpecific = Array.from(new Set(specificNames));
          if (uniqueSpecific.length > 0) {
            resolve(uniqueSpecific);
          } else if (hasPhysicalUsbOrHid) {
            resolve(['USB 鼠标设备（已连接）']);
          } else {
            resolve([]);
          }
        } catch {
          resolve([]);
        }
      }
    );
  });
}
