using UnrealBuildTool;

public class FieldGameplayEditorTarget : TargetRules
{
    public FieldGameplayEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("FieldGameplay");
    }
}
