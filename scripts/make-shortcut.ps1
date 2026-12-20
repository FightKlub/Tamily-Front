# Puts a "Tamily" shortcut on the Desktop (also when Windows keeps the Desktop in OneDrive).
#   powershell -ExecutionPolicy Bypass -File scripts\make-shortcut.ps1
$front = Split-Path -Parent $PSScriptRoot
$link = Join-Path ([Environment]::GetFolderPath("Desktop")) "Tamily.lnk"
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
$s.TargetPath = Join-Path $front "Start Tamily.cmd"
$s.WorkingDirectory = $front
$s.WindowStyle = 1   # visible: it closes by itself, and shows why if the start fails
$s.IconLocation = "$env:SystemRoot\System32\imageres.dll,18"
$s.Description = "Open the Tamily app"
$s.Save()
Write-Output $link
