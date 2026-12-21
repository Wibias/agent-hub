#include "CoreMinimal.h"

#if WITH_DEV_AUTOMATION_TESTS
#include "Components/BoxComponent.h"
#include "Components/SphereComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "Misc/AutomationTest.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FFieldGameplayTest, "AgentHub.FieldGameplay.MoveBlockReset",
    EAutomationTestFlags::ClientContext | EAutomationTestFlags::ProductFilter)

bool FFieldGameplayTest::RunTest(const FString& Parameters)
{
    UWorld* World = nullptr;
    for (const FWorldContext& Context : GEngine->GetWorldContexts())
    {
        if (Context.WorldType == EWorldType::Game)
        {
            World = Context.World();
            break;
        }
    }
    if (!TestNotNull(TEXT("Standalone game world"), World)
        || !TestTrue(TEXT("Standalone play has started"), World->HasBegunPlay() && World->GetNetMode() == NM_Standalone))
    {
        return false;
    }

    APawn* Pawn = World->SpawnActor<APawn>();
    AActor* Wall = World->SpawnActor<AActor>();
    if (!TestNotNull(TEXT("Fixture pawn"), Pawn) || !TestNotNull(TEXT("Fixture wall"), Wall))
    {
        return false;
    }

    USphereComponent* Body = NewObject<USphereComponent>(Pawn);
    Pawn->AddInstanceComponent(Body);
    Pawn->SetRootComponent(Body);
    Body->InitSphereRadius(20.0f);
    Body->SetCollisionProfileName(TEXT("Pawn"));
    Body->RegisterComponent();
    const FVector Origin(0.0, 0.0, 300.0);
    Pawn->SetActorLocation(Origin, false, nullptr, ETeleportType::TeleportPhysics);

    UBoxComponent* Barrier = NewObject<UBoxComponent>(Wall);
    Wall->AddInstanceComponent(Barrier);
    Wall->SetRootComponent(Barrier);
    Barrier->InitBoxExtent(FVector(20.0, 100.0, 100.0));
    Barrier->SetCollisionProfileName(TEXT("BlockAll"));
    const bool bDisableBlocking = FParse::Param(FCommandLine::Get(), TEXT("FieldNoBlocking"));
    if (bDisableBlocking)
    {
        Barrier->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    }
    Barrier->RegisterComponent();
    Wall->SetActorLocation(Origin + FVector(150.0, 0.0, 0.0));

    FHitResult FreeHit;
    Pawn->AddActorWorldOffset(FVector(60.0, 0.0, 0.0), true, &FreeHit);
    const FVector FreePosition = Pawn->GetActorLocation();
    TestTrue(TEXT("Free move reaches 60 cm without a blocking hit"),
        !FreeHit.bBlockingHit && FreePosition.Equals(Origin + FVector(60.0, 0.0, 0.0), 0.1));

    FHitResult WallHit;
    Pawn->AddActorWorldOffset(FVector(180.0, 0.0, 0.0), true, &WallHit);
    const FVector EndPosition = Pawn->GetActorLocation();
    // The geometric contact is 110 cm. MoveComponent pulls the sweep back slightly.
    TestTrue(TEXT("Wall blocks the swept pawn before penetration"),
        WallHit.bBlockingHit && WallHit.GetActor() == Wall
        && EndPosition.X >= 108.0 && EndPosition.X <= 110.0
        && FMath::IsNearlyEqual(EndPosition.Y, Origin.Y, 0.1)
        && FMath::IsNearlyEqual(EndPosition.Z, Origin.Z, 0.1));

    Pawn->SetActorLocation(Origin, false, nullptr, ETeleportType::TeleportPhysics);
    const FVector ResetPosition = Pawn->GetActorLocation();
    TestTrue(TEXT("Reset restores the complete spawn position"), ResetPosition.Equals(Origin, 0.1));

    FHitResult ReplayHit;
    Pawn->AddActorWorldOffset(FVector(60.0, 0.0, 0.0), true, &ReplayHit);
    const FVector ReplayPosition = Pawn->GetActorLocation();
    TestTrue(TEXT("Free move works again after reset"),
        !ReplayHit.bBlockingHit && ReplayPosition.Equals(FreePosition, 0.1));

    AddInfo(FString::Printf(
        TEXT("FieldGameplay blocking=%d free_x=%.2f end_x=%.2f hit_wall=%d reset_x=%.2f replay_x=%.2f"),
        !bDisableBlocking, FreePosition.X, EndPosition.X,
        WallHit.bBlockingHit && WallHit.GetActor() == Wall, ResetPosition.X, ReplayPosition.X));
    Pawn->Destroy();
    Wall->Destroy();
    return true;
}
#endif
