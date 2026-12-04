param([string]$Stockfish = $env:STOCKFISH)
$ErrorActionPreference = 'Stop'
$projectDir = Split-Path $PSScriptRoot -Parent
$javaDir = if ($env:JAVA_HOME) { $env:JAVA_HOME } else { Split-Path (Split-Path (Get-Command java).Source -Parent) -Parent }
$gradleDir = if ($env:GRADLE_USER_HOME) { $env:GRADLE_USER_HOME } else { Join-Path $env:USERPROFILE '.gradle' }
$kotlinJar = Get-ChildItem "$gradleDir/caches/modules-2/files-2.1/org.jetbrains.kotlin/kotlin-stdlib/2.0.21" -Recurse -Filter '*.jar' | Select-Object -First 1 -ExpandProperty FullName
$classesDir = Join-Path $projectDir 'app/build/tmp/kotlin-classes/debug'
$testClassesDir = Join-Path $PSScriptRoot 'build/native'
$stubClassesDir = Join-Path $PSScriptRoot 'build/native-stubs'
$depsDir = Join-Path $PSScriptRoot 'build/deps'
New-Item -ItemType Directory -Force $testClassesDir,$stubClassesDir,$depsDir | Out-Null
$jsonJar = Join-Path $depsDir 'json.jar'
if (!(Test-Path $jsonJar)) { Invoke-WebRequest -Uri https://repo.maven.apache.org/maven2/org/json/json/20240303/json-20240303.jar -OutFile $jsonJar }
& "$javaDir/bin/javac.exe" -d $stubClassesDir "$PSScriptRoot/native-stubs/android/content/Context.java" "$PSScriptRoot/native-stubs/android/util/AtomicFile.java"
if ($LASTEXITCODE -ne 0) { throw 'host stubs javac failed' }
$classpath = "$testClassesDir;$stubClassesDir;$jsonJar;$classesDir;$kotlinJar"
& "$javaDir/bin/javac.exe" -cp $classpath -d $testClassesDir "$PSScriptRoot/NativeOptionsTest.java" "$PSScriptRoot/NativeSnapshotTest.java" "$PSScriptRoot/NativeReviewStoreTest.java" "$PSScriptRoot/NativeParallelTest.java" "$PSScriptRoot/NativeSmoke.java"
if ($LASTEXITCODE -ne 0) { throw 'javac failed; run :app:compileDebugKotlin first' }
foreach ($test in @('NativeOptionsTest','NativeSnapshotTest','NativeReviewStoreTest')) {
    & "$javaDir/bin/java.exe" -cp $classpath $test
    if ($LASTEXITCODE -ne 0) { throw "$test failed" }
}
if ($Stockfish) {
    foreach ($test in @('NativeSmoke','NativeParallelTest')) {
        & "$javaDir/bin/java.exe" -cp $classpath $test $Stockfish
        if ($LASTEXITCODE -ne 0) { throw "$test failed" }
    }
}
