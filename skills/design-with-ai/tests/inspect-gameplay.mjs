import { attachDevtools, waitForScene, threeCall } from 'threejs-devtools-mcp/playwright';

// Install on a fresh isolated context before navigating to the local game.
export async function inspectGameplay(context) {
  await attachDevtools(context, { connect: false });
  return async (page, names) => {
    await waitForScene(page);
    const objects = {};
    for (const name of names) {
      const o = await threeCall(page, 'object_details', { name });
      // Version 0.5.0 serializes the local visible flag only when false.
      objects[name] = { position: o.worldPosition, visible: o.visible !== false,
        owner: o.userData?.owner, scale: o.worldScale };
    }
    return objects;
  };
}
