#!/usr/bin/env bash
# Read-only preflight; never prints environment values or changes workloads.
set -euo pipefail
namespace=${1:-lumate}
command -v kubectl >/dev/null
command -v python3 >/dev/null
kubectl -n "$namespace" get pods,pvc -o json | python3 -c '
import json,sys
items=json.load(sys.stdin)["items"]
claims={x["metadata"]["name"]:x for x in items if x["kind"]=="PersistentVolumeClaim"}
pods=[x for x in items if x["kind"]=="Pod" and x["metadata"]["name"].startswith("lumate-pg-")]
errors=[]
if not pods: errors.append("未找到 lumate-pg 数据库 Pod，请确认数据库部署位置")
for pod in pods:
    volumes={v["name"]:v for v in pod["spec"].get("volumes",[])}
    for c in pod["spec"]["containers"]:
        if "postgres" not in c["image"]: continue
        env={e["name"]:e for e in c.get("env",[])}
        if "PGDATA" in env and "value" not in env["PGDATA"]:
            errors.append("PGDATA 来自引用，需要运维核实实际数据目录"); continue
        path=env.get("PGDATA",{}).get("value","/var/lib/postgresql/data").rstrip("/")
        mounts=[m for m in c.get("volumeMounts",[]) if path==m["mountPath"].rstrip("/") or path.startswith(m["mountPath"].rstrip("/")+"/")]
        mount=max(mounts,key=lambda m:len(m["mountPath"]),default={})
        claim=volumes.get(mount.get("name"),{}).get("persistentVolumeClaim",{}).get("claimName")
        if not claim: errors.append("数据库数据目录未挂载 PVC"); continue
        if claims.get(claim,{}).get("status",{}).get("phase")!="Bound": errors.append("数据库 PVC 未绑定："+claim)
        else: print("数据库持久卷已绑定："+claim)
if errors:
    for e in errors: print("阻止更新："+e,file=sys.stderr)
    sys.exit(1)
print("持久卷初检完成；仍须验证备份、数据库连接目标及应用文件目录。")
'
