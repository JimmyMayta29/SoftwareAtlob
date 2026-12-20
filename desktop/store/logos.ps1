param([Parameter(Mandatory=$true)][string]$Destino)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$icono=[Drawing.Image]::FromFile((Resolve-Path "$PSScriptRoot/../build/icon.png").Path)
try {
    $tamanos=@{StoreLogo=50;Square44=44;Square150=150;Ficha=300}
    foreach ($nombre in $tamanos.Keys) {
        $n=$tamanos[$nombre]
        $imagen=[Drawing.Bitmap]::new($n,$n)
        $g=[Drawing.Graphics]::FromImage($imagen)
        try {
            $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.DrawImage($icono,0,0,$n,$n)
            $imagen.Save((Join-Path $Destino "$nombre.png"),[Drawing.Imaging.ImageFormat]::Png)
        } finally { $g.Dispose(); $imagen.Dispose() }
    }
} finally { $icono.Dispose() }
