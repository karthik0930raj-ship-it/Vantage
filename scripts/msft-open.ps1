# Attach only to the exact workbook already in the Windows Running Object Table.
$ErrorActionPreference='Stop'
$request=[Console]::In.ReadToEnd() | ConvertFrom-Json
if(!(Get-Process EXCEL -ErrorAction SilentlyContinue)){'null';exit}
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
public static class ExcelSessions {
 [DllImport("ole32.dll")] static extern int GetRunningObjectTable(int r, out IRunningObjectTable t);
 [DllImport("ole32.dll")] static extern int CreateBindCtx(int r, out IBindCtx c);
 public static object Find(string path) {
  IRunningObjectTable table; GetRunningObjectTable(0,out table);
  IBindCtx ctx; CreateBindCtx(0,out ctx);
  IEnumMoniker entries; table.EnumRunning(out entries);
  var item=new IMoniker[1];
  while(entries.Next(1,item,IntPtr.Zero)==0){
   try {
    string name; item[0].GetDisplayName(ctx,null,out name);
    if(String.Equals(name,path,StringComparison.OrdinalIgnoreCase)){
     object doc; table.GetObject(item[0],out doc); return doc;
    }
   } catch (COMException) {}
  }
  return null;
 }
}
"@
$target=$request.file
$book=[ExcelSessions]::Find($target)
if(!$book){
 $account=Get-ItemProperty HKCU:\Software\Microsoft\OneDrive\Accounts\Personal -ErrorAction SilentlyContinue
 if($account.cid -and $account.UserFolder -and $target.StartsWith($account.UserFolder+'\',[StringComparison]::OrdinalIgnoreCase)){
   $target='https://d.docs.live.net/'+$account.cid+$target.Substring($account.UserFolder.Length).Replace('\','/')
   $book=[ExcelSessions]::Find($target)
 }
}
if(!$book){'null';exit}
if($book.FullName -ne $target -or $book.ReadOnly){throw 'No writable session'}
function Read-Inputs {
 $map=@{}
 foreach($name in 'Base','Downside','Upside','Statements'){
   $formula=$book.Worksheets.Item($name).Range('A1:L44').Formula
   $grid=$book.Worksheets.Item($name).Range('A1:L44').Value2
   foreach($key in $request.keys){
     if($key -match "^$name!([A-L])([0-9]+)$"){
       $col=[int][char]$Matches[1]-64
       $v=$grid[[int]$Matches[2],$col]
       if($v -isnot [double] -or ([string]$formula[[int]$Matches[2],$col]).StartsWith("=")){throw "Not numeric: $key $v"}
       $map[$key]=$v
     }
   }
 }
 return $map
}
$values=Read-Inputs
$control=$null
try{$control=$book.Worksheets.Item('Versions').Range('B5')}catch{}
$command=if($control){[string]$control.Value2}else{''}
if($request.patch){
 if($request.command -and $command -ne $request.command){throw 'Changed restore request'}
 foreach($key in $request.keys){
   if([math]::Abs($values[$key]-[double]$request.expected.$key) -gt 1e-14*[math]::Max(1,[math]::Abs($values[$key]))){throw 'Changed since read'}
 }
 foreach($entry in $request.patch.psobject.Properties){
   $key=$entry.Name
   $sheet,$address=$key.Split('!')
   $cell=$book.Worksheets.Item($sheet).Range($address)
   if($cell.HasFormula -or $cell.Value2 -ne $values[$key]){throw 'Changed during sync'}
   $cell.Value2=[double]$entry.Value
 }
 $values=Read-Inputs
}
if($request.command -and $control.Value2 -eq $request.command){$control.ClearContents() | Out-Null}
@{values=$values;command=$command} | ConvertTo-Json -Compress
