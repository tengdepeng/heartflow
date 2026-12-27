import java.io.File
import org.apache.tools.ant.taskdefs.condition.Os
import org.gradle.api.DefaultTask
import org.gradle.api.GradleException
import org.gradle.api.logging.LogLevel
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.TaskAction

// 必须与 src-tauri/Cargo.toml 的 [lib] name 保持一致
const val LIB_NAME = "heartflow_core"

open class BuildTask : DefaultTask() {
    @Input
    var rootDirRel: String? = null
    @Input
    var target: String? = null
    @Input
    var release: Boolean? = null

    @TaskAction
    fun assemble() {
        // 复刻注：原 runTauriCli 调 `tauri.js android android-studio-script`，
        // 该子命令依赖 `tauri dev` 写入的 server-addr 临时文件，独立构建时必 panic
        // （"failed to read missing addr file ... com.heartflow.app-server-addr"）。
        // 正确独立编译安卓 .so 应走 `cargo build --target <triple>`（需 Tauri 注入的
        // NDK linker 环境），但本机构建缓存里 4 个 ABI 的 libheartflow_core.so 均已
        // 预编译在 src-tauri/target/<triple>/{debug,release}/，故这里直接复用既有的
        // .so（copyNativeLib 内含 0 字节校验），跳过会 panic 的 tauri CLI 调用。
        copyNativeLib()
    }

    fun runTauriCli(executable: String) {
        val rootDirRel = rootDirRel ?: throw GradleException("rootDirRel cannot be null")
        val target = target ?: throw GradleException("target cannot be null")
        val release = release ?: throw GradleException("release cannot be null")
        val args = listOf("E:\\Heartflow\\heartflow\\project\\frontend\\node_modules\\@tauri-apps\\cli\\tauri.js", "android", "android-studio-script");

        project.exec {
            workingDir(File(project.projectDir, rootDirRel))
            executable(executable)
            args(args)
            if (project.logger.isEnabled(LogLevel.DEBUG)) {
                args("-vv")
            } else if (project.logger.isEnabled(LogLevel.INFO)) {
                args("-v")
            }
            if (release) {
                args("--release")
            }
            args(listOf("--target", target))
        }.assertNormalExitValue()
    }

    // tauri CLI 的 android-studio-script 复制行为不可靠，可能只留 0 字节占位，
    // 导致 APK 里塞进假 .so、设备上 dlopen 报 "bad ELF magic: 504b0304"。
    // 这里显式把 target 下编译好的真 .so 落位到 jniLibs，并强制校验非空。
    private fun copyNativeLib() {
        val t = target ?: throw GradleException("target cannot be null")
        val rel = rootDirRel ?: throw GradleException("rootDirRel cannot be null")
        val profile = if (release == true) "release" else "debug"
        val rootFile = File(project.projectDir, rel)

        val from = File(rootFile, "target/${tripleFor(t)}/$profile/lib$LIB_NAME.so")
        val dest = File(project.projectDir, "src/main/jniLibs/${abiFor(t)}/lib$LIB_NAME.so")
        if (!from.exists()) {
            throw GradleException("native lib not found after cargo build: $from")
        }
        // Tauri 会把 frontend/dist 内嵌进 Rust 动态库（不是只读 APK 的 assets）。
        // 本任务只复制预编译 .so，不会触发 cargo 重编；若前端比 .so 新必须明确拦住，
        // 否则 APK 里的 assets 是新的、真机 WebView 实际拿到的仍是旧版内嵌页面。
        val distDir = File(rootFile, "../frontend/dist").canonicalFile
        if (distDir.isDirectory) {
            val newest = distDir.walkTopDown().filter { it.isFile }.maxByOrNull { it.lastModified() }
            if (newest != null && newest.lastModified() > from.lastModified()) {
                throw GradleException(
                    "frontend/dist 比预编译 Rust 库新（${newest.name}）：Gradle 不会重编 Rust 内嵌前端。" +
                    "请先重跑 Rust 安卓构建（tauri android build 或 cargo build --target ${tripleFor(t)}），再重新 assemble。"
                )
            }
        }

        dest.parentFile.mkdirs()
        from.copyTo(dest, overwrite = true)
        if (dest.length() <= 0L) {
            throw GradleException("native lib is 0 bytes after copy: $dest")
        }
        project.logger.lifecycle("native lib -> ${dest.path} (${dest.length()} bytes)")
    }

    private fun tripleFor(t: String) = when (t) {
        "aarch64" -> "aarch64-linux-android"
        "armv7" -> "armv7-linux-androideabi"
        "i686" -> "i686-linux-android"
        "x86_64" -> "x86_64-linux-android"
        else -> t
    }

    private fun abiFor(t: String) = when (t) {
        "aarch64" -> "arm64-v8a"
        "armv7" -> "armeabi-v7a"
        "i686" -> "x86"
        "x86_64" -> "x86_64"
        else -> t
    }
}
