Option Explicit
Dim shell, filesystem, root, command
Set shell = CreateObject("WScript.Shell")
Set filesystem = CreateObject("Scripting.FileSystemObject")
root = filesystem.GetParentFolderName(WScript.ScriptFullName)
command = Chr(34) & filesystem.BuildPath(root, "start-map-editor.bat") & Chr(34)
shell.Run command, 0, False
