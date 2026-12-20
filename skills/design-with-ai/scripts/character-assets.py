"""Probe a local MPFB bridge over MCP stdio, optionally create two weighted test actors."""
import argparse
import asyncio
import json
import os
from pathlib import Path


async def run(args):
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client

    server = StdioServerParameters(
        command=str(args.server.resolve(strict=True)),
        env={"MPFB_BRIDGE_HOST": "127.0.0.1", "MPFB_BRIDGE_PORT": str(args.port)},
    )
    async with stdio_client(server) as streams, ClientSession(*streams) as session:
        info = await session.initialize()
        print(json.dumps({"server": info.serverInfo.name, "version": info.serverInfo.version}))

        async def call(tool, **params):
            response = await asyncio.wait_for(session.call_tool("mpfb_" + tool, params), 60)
            if response.isError or not response.content:
                raise RuntimeError(f"{tool} failed: {response.content}")
            envelope = json.loads(response.content[0].text)
            print(json.dumps(envelope), flush=True)
            if envelope.get("status") != "ok":
                raise RuntimeError(f"{tool} rejected by bridge")
            return envelope["result"]

        status = await call("get_status")
        if status["state"] != "ok":
            raise RuntimeError("MPFB unavailable")
        await call("list_rigs")
        if not args.create_pair:
            return
        names = set()
        for height, weight in ((0.72, 0.37), (0.29, 0.74)):
            actor = await call("create_human", age=0.61, gender=0.85, height=height,
                               proportions=height, weight=weight, muscle=weight, scale=0.1)
            name = actor["basemesh_name"]
            if not name or name in names or not actor["performed"]:
                raise RuntimeError("Expected a new basemesh")
            names.add(name)
            rig = await call("add_rig", name=name, identifier="mixamo", import_weights=True)
            if (rig["basemesh_name"] != name or not rig["rig_object_name"] or
                    not all(rig[k] for k in ("added", "weights_loaded", "armature_modifier_added"))):
                raise RuntimeError(f"Unverified rig on {name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--server", required=True, type=Path)
    parser.add_argument("--port", type=int, default=int(os.getenv("MPFB_BRIDGE_PORT", "9877")))
    parser.add_argument("--create-pair", action="store_true", help="Modify the connected Blender scene")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Expected a TCP port")
    asyncio.run(run(args))
