#!/bin/sh
# same suite as test.bat, for when you are already in a shell
cd "$(dirname "$0")" || exit 1
JUNIT=lib/junit-platform-console-standalone-1.11.3.jar
[ -f "$JUNIT" ] || { echo "download junit-platform-console-standalone-1.11.3.jar into lib/ first"; exit 1; }

mkdir -p out test-out
find src -name '*.java' > sources.txt && javac -encoding UTF-8 -cp "lib/*" -d out @sources.txt || exit 1
find test -name '*.java' > tsources.txt && javac -encoding UTF-8 -cp "out;lib/*" -d test-out @tsources.txt || exit 1
rm -f sources.txt tsources.txt

java -cp "out;test-out;lib/*" org.junit.platform.console.ConsoleLauncher execute --scan-class-path --details=tree --disable-banner
