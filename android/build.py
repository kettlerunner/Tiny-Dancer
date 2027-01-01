"""Build an APK with the Android SDK directly. No Gradle or hosted build service."""
import argparse
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WIN = os.name == "nt"


def run(*cmd, **kwargs):
    subprocess.run(list(map(str, cmd)), check=True, **kwargs)


def build():
    p = argparse.ArgumentParser(description=__doc__)
    sdk = Path(os.getenv("ANDROID_HOME") or os.getenv("ANDROID_SDK_ROOT") or "sdk")
    p.add_argument("--tools", type=Path, default=sdk / "build-tools/36.0.0")
    p.add_argument("--platform", type=Path, default=sdk / "platforms/android-36/android.jar")
    p.add_argument("--out", type=Path, default=HERE / "out/Tiny-Dancer.apk")
    p.add_argument("--test", action="store_true", help="Isolated test application with a synthetic self-test")
    a = p.parse_args()
    tool = a.tools.resolve()
    platform = a.platform.resolve()
    out = a.out.resolve()
    if a.test:
        out = out.with_name(out.stem + "-test.apk")
    out.parent.mkdir(parents=True, exist_ok=True)
    if not platform.is_file() or not tool.is_dir() or not shutil.which("javac"):
        p.error("Set ANDROID_HOME and put JDK 21 on PATH. See android/README.md.")
    sdkjar = tool / "lib"
    aapt = tool / ("aapt2.exe" if WIN else "aapt2")
    signer = ["java", "-jar", sdkjar / "apksigner.jar"]
    align = tool / ("zipalign.exe" if WIN else "zipalign")
    with tempfile.TemporaryDirectory(prefix="td-build-") as scratch:
        tmp = Path(scratch)
        assets = tmp / "assets"
        assets.mkdir()
        for path in (ROOT / "local404/static").iterdir():
            if path.suffix in {".css", ".html", ".js", ".svg"}:
                shutil.copyfile(path, assets / path.name)
        for path in (HERE / "web").iterdir():
            if path.suffix in {".css", ".js"}:
                shutil.copyfile(path, assets / path.name)
        manifest = HERE / "AndroidManifest.xml"
        extra = []
        if a.test:
            # Same code and resources but a separate application ID. No fixture in the player.
            text = manifest.read_text("utf-8").replace('android:name=".', 'android:name="io.github.kettlerunner.tinydancer.')
            text = text.replace('package="io.github.kettlerunner.tinydancer"', 'package="io.github.kettlerunner.tinydancer.check"')
            text = text.replace('android:label="Tiny Dancer"', 'android:debuggable="true" android:label="Tiny Dancer Check"')
            text = text.replace('tinydancer.Main"', 'tinydancer.Check"')
            manifest = tmp / "AndroidManifest.xml"
            manifest.write_text(text, "utf-8")
            extra = [HERE / "tests/Check.java"]
        run(aapt, "compile", "--dir", HERE / "res", "-o", tmp / "resources.zip")
        apk = tmp / "unsigned.apk"
        run(aapt, "link", "-I", platform, "--manifest", manifest, "-A", assets, "-o", apk, tmp / "resources.zip")
        classes = tmp / "classes"
        classes.mkdir()
        run("javac", "-encoding", "UTF-8", "--release", "8", "-Xlint:-options",
            "-classpath", platform, "-d", classes, *sorted((HERE / "src").glob("*.java")), *extra)
        jar = tmp / "app.jar"
        run("jar", "cf", jar, "-C", classes, ".")
        run("java", "-cp", sdkjar / "d8.jar", "com.android.tools.r8.D8", "--release",
            "--min-api", "26", "--lib", platform, "--output", tmp, jar)
        with zipfile.ZipFile(apk, "a") as z:
            z.write(tmp / "classes.dex", "classes.dex", compress_type=zipfile.ZIP_DEFLATED)
        aligned = tmp / "aligned.apk"
        run(align, "-f", "4", apk, aligned)
        key = Path(os.environ.get("TINY_DANCER_KEY", tmp / "temporary.p12")).resolve()
        if key.is_relative_to(ROOT):
            p.error("Keep signing material outside the checkout.")
        env = os.environ.copy()
        if "TINY_DANCER_KEY" not in env:
            env["TD_STORE_PASS"] = secrets.token_urlsafe(32)
            run("keytool", "-genkeypair", "-keystore", key, "-alias", "test", "-storepass:env",
                "TD_STORE_PASS", "-keyalg", "RSA", "-keysize", "2048", "-validity", "90",
                "-dname", "CN=Tiny Dancer Temporary Build", env=env)
        elif not key.is_file() or not env.get("TD_STORE_PASS"):
            p.error("Provide the existing signing key and TD_STORE_PASS.")
        signed = tmp / "signed.apk"
        run(*signer, "sign", "--ks", key, "--ks-pass", "env:TD_STORE_PASS", "--out", signed, aligned, env=env)
        run(*signer, "verify", "--verbose", signed)
        run(align, "-c", "4", signed)
        shutil.copyfile(signed, out)
    print(out)


if __name__ == "__main__":
    build()
