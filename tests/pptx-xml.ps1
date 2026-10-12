param([Parameter(Mandatory=$true)][string]$Path)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[IO.Compression.ZipFile]::OpenRead($Path)
try {
  foreach($entry in $zip.Entries){
    if($entry.FullName -notmatch '\.(xml|rels)$'){continue}
    $reader=[IO.StreamReader]::new($entry.Open())
    try { [xml]$doc=$reader.ReadToEnd() } finally { $reader.Dispose() }
    $ns=[Xml.XmlNamespaceManager]::new($doc.NameTable)
    $ns.AddNamespace('a','http://schemas.openxmlformats.org/drawingml/2006/main')
    $ns.AddNamespace('p','http://schemas.openxmlformats.org/presentationml/2006/main')
    if($doc.SelectNodes('//a:p//a:p',$ns).Count){throw "Nested text paragraphs: $($entry.FullName)"}
    foreach($body in $doc.SelectNodes('//p:txBody',$ns)){
      if(!$body.SelectSingleNode('a:p',$ns)){throw 'Text body lacks a paragraph'}
    }
    foreach($map in $doc.SelectNodes('//p:clrMapOvr',$ns)){
      if(!$map.SelectSingleNode('a:masterClrMapping|a:overrideClrMapping',$ns)){throw 'Empty color-map override'}
    }
    if($entry.FullName.EndsWith('.rels')){
      $base=$entry.FullName -replace '_rels/','' -replace '[^/]+$',''
      foreach($rel in $doc.DocumentElement.ChildNodes){
        if($rel.TargetMode -eq 'External'){continue}
        $uri=[Uri]::new([Uri]::new("https://package/$base"),[string]$rel.Target)
        if(!$zip.GetEntry($uri.AbsolutePath.TrimStart('/'))){throw "Missing relationship target: $($rel.Target)"}
      }
    }
  }
  Write-Output 'PASS all PPTX XML parses; paragraph structure, color maps and relationship targets are valid.'
} finally { $zip.Dispose() }
