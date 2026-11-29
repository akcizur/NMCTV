$ErrorActionPreference = "Stop"

$repoUrl = "https://github.com/akcizur/NMCTV.git"
$upstreamUrl = "https://github.com/NuvioMedia/NuvioDesktop.git"

$origin = git remote get-url origin 2>$null
if ($LASTEXITCODE -eq 0 -and $origin) {
    git remote set-url origin $repoUrl
} else {
    git remote add origin $repoUrl
}

$upstream = git remote get-url upstream 2>$null
if ($LASTEXITCODE -eq 0 -and $upstream) {
    git remote set-url upstream $upstreamUrl
} else {
    git remote add upstream $upstreamUrl
}

if ($LASTEXITCODE -ne 0) { throw "Git remote configuration failed." }
git remote -v
