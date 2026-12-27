param([string]$Photos=(Join-Path $PSScriptRoot '../../照片'),[string]$Events=(Join-Path $PSScriptRoot '../纪念日.txt'),[string]$OutputDir=(Join-Path $PSScriptRoot ('../../2027日历_'+(Get-Date -Format yyyyMMdd_HHmmss))),[string]$Palette,[ValidateSet('landscape','portrait')][string]$Layout)
$ErrorActionPreference='Stop'
$runtime=Join-Path $HOME '.cache/codex-runtimes/codex-primary-runtime/dependencies/node'
$env:NODE_PATH=Join-Path $runtime 'node_modules'
$exe=Join-Path $runtime 'bin/node.exe'
if(!(Test-Path $exe)){$exe='node'}
if(!$PSBoundParameters.ContainsKey('Events') -and ($PSBoundParameters.ContainsKey('Photos') -or !(Test-Path -LiteralPath $Events))){$Events='-'}
$arguments=@((Join-Path $PSScriptRoot 'render.cjs'),$Photos,$Events,$OutputDir)
if($Palette){$arguments+=$Palette}
if($Layout){$arguments+="--layout=$Layout"}
& $exe @arguments
if($LASTEXITCODE){throw '请根据上方提示检查照片、字体或日期'}
if(Test-Path -LiteralPath $OutputDir){Write-Output (Resolve-Path -LiteralPath $OutputDir).Path}

