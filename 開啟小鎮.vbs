Option Explicit
Dim shell, filesystem, root, project, launcher
Set shell = CreateObject("WScript.Shell")
Set filesystem = CreateObject("Scripting.FileSystemObject")
root = filesystem.GetParentFolderName(WScript.ScriptFullName)
project = root
launcher = filesystem.BuildPath(project, "start-map-editor.bat")
If Not filesystem.FileExists(launcher) Then
    MsgBox "AI-town launcher not found:" & vbCrLf & launcher, 16, "AI-town"
    WScript.Quit 1
End If
shell.Run Chr(34) & launcher & Chr(34), 0, False
