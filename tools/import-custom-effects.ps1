Add-Type -AssemblyName System.Drawing
$projectRoot=Split-Path $PSScriptRoot -Parent
$sourceRoot=Join-Path $projectRoot '临时文件夹'
$targetRoot=Join-Path $projectRoot 'public/assets/effects/textures'
New-Item -ItemType Directory -Path $targetRoot -Force | Out-Null
$configPath=Join-Path $projectRoot 'data/visual-effects.json'
$config=Get-Content -LiteralPath $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
$gifFile=Get-ChildItem -LiteralPath $sourceRoot -Filter *.gif | Select-Object -First 1
if($gifFile){
$gif=[System.Drawing.Image]::FromFile($gifFile.FullName)
$dimension=New-Object System.Drawing.Imaging.FrameDimension($gif.FrameDimensionsList[0])
$count=$gif.GetFrameCount($dimension)
$delays=$gif.GetPropertyItem(20736).Value
$durations=@(for($i=0;$i -lt $count;$i++){[Math]::Max(0.01,[BitConverter]::ToInt32($delays,$i*4)/100)})
$atlas=New-Object System.Drawing.Bitmap(($gif.Width*$count),$gif.Height)
$g=[System.Drawing.Graphics]::FromImage($atlas)
for($i=0;$i -lt $count;$i++){$null=$gif.SelectActiveFrame($dimension,$i);$g.DrawImage($gif,($i*$gif.Width),0,$gif.Width,$gif.Height)}
$atlas.Save((Join-Path $targetRoot 'Death_Static.png'),[System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose();$atlas.Dispose();$gif.Dispose()
$config.deathTransition=[pscustomobject]@{texture='effects/textures/Death_Static.png';frames=$count;frameDurations=$durations;duration=($durations|Measure-Object -Sum).Sum;hold=2;fade=0.8}
}
$cracks=@(Get-ChildItem -LiteralPath $sourceRoot -Filter 'DMG_*.png' | Sort-Object Name | ForEach-Object {
 Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $targetRoot $_.Name) -Force
 'effects/textures/'+$_.Name
})
if($cracks.Count){
 $config.deathTransition | Add-Member -NotePropertyName crackTextures -NotePropertyValue $cracks -Force
 $config.deathTransition | Add-Member -NotePropertyName crackFade -NotePropertyValue 0.35 -Force
}
$config|ConvertTo-Json -Depth 10|Set-Content (Join-Path $projectRoot 'data/visual-effects.json') -Encoding UTF8
