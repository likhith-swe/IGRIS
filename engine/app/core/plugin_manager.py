import ast
import json
import logging
import os
import re
from typing import Any, Dict, List

logger = logging.getLogger(__name__)

ALLOWED_CATEGORIES = frozenset({"strategies", "indicators", "risk", "brokers", "analytics", "ai"})
ALLOWED_EXTENSIONS = frozenset({".py", ".yaml", ".yml", ".json", ".md"})
PLUGIN_NAME_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")
FILENAME_RE = re.compile(r"^[a-zA-Z0-9_.-]{1,128}$")

DISALLOWED_IMPORTS = frozenset({
    "os", "subprocess", "sys", "socket", "ctypes", "shutil", "importlib",
    "builtins", "pty", "fcntl", "multiprocessing", "threading", "http", "urllib",
})
DISALLOWED_CALLS = frozenset({"eval", "exec", "__import__", "compile", "open", "getattr", "setattr", "delattr"})


def validate_python_ast(source: str, filename: str = "<plugin>") -> None:
    """
    Static AST validation rejecting dangerous imports and dynamic execution calls.
    Note: AST filtering is defense-in-depth, NOT an OS/container sandbox.
    """
    try:
        tree = ast.parse(source, filename=filename)
    except SyntaxError as exc:
        raise ValueError(f"Invalid Python syntax in {filename}: {exc}") from exc

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root_mod = alias.name.split(".")[0]
                if root_mod in DISALLOWED_IMPORTS:
                    raise ValueError(f"Disallowed import '{alias.name}' in {filename}.")
        elif isinstance(node, ast.ImportFrom):
            if node.module:
                root_mod = node.module.split(".")[0]
                if root_mod in DISALLOWED_IMPORTS:
                    raise ValueError(f"Disallowed import from '{node.module}' in {filename}.")
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in DISALLOWED_CALLS:
                raise ValueError(f"Disallowed builtin call '{node.func.id}' in {filename}.")


class PluginManager:
    """
    Plugin registry for IGRIS.
    Handles strictly validated plugin metadata discovery and gated installation.
    """
    def __init__(self, plugins_dir: str = "/app/plugins"):
        if os.getenv("VERCEL") == "1":
            self.plugins_dir = "/tmp/plugins"
        elif not os.path.exists(plugins_dir):
            base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
            self.plugins_dir = os.path.join(base_dir, "plugins")
        else:
            self.plugins_dir = plugins_dir

        self.registry: Dict[str, Dict[str, Any]] = {}
        self._initialize_directories()

    def _initialize_directories(self) -> None:
        os.makedirs(self.plugins_dir, exist_ok=True)
        self.reload_registry()

    def _safe_plugin_dir(self, category: str, name: str) -> str:
        if category not in ALLOWED_CATEGORIES:
            raise ValueError(f"Unsupported plugin category '{category}'. Allowed: {sorted(ALLOWED_CATEGORIES)}")
        if not PLUGIN_NAME_RE.match(name):
            raise ValueError("Invalid plugin name. Allowed characters: alphanumeric, '_', '-', max 64 chars.")

        cat_real = os.path.realpath(os.path.join(self.plugins_dir, category))
        dest_real = os.path.realpath(os.path.join(cat_real, name))
        if os.path.commonpath([cat_real, dest_real]) != cat_real or dest_real == cat_real:
            raise ValueError("Path traversal detected in plugin destination.")
        return dest_real

    def reload_registry(self) -> None:
        self.registry.clear()
        if not os.path.exists(self.plugins_dir):
            return

        for category in sorted(ALLOWED_CATEGORIES):
            cat_path = os.path.join(self.plugins_dir, category)
            os.makedirs(cat_path, exist_ok=True)
            for plugin_name in os.listdir(cat_path):
                plugin_path = os.path.join(cat_path, plugin_name)
                if os.path.isdir(plugin_path):
                    meta_file = os.path.join(plugin_path, "metadata.json")
                    if os.path.exists(meta_file):
                        try:
                            with open(meta_file, "r", encoding="utf-8") as f:
                                meta = json.load(f)
                            plugin_id = f"{category}:{plugin_name}"
                            self.registry[plugin_id] = {
                                "id": plugin_id,
                                "name": meta.get("name", plugin_name),
                                "category": category,
                                "version": meta.get("version", "1.0.0"),
                                "path": plugin_path,
                                "enabled": meta.get("enabled", True),
                            }
                        except Exception as e:
                            logger.error(f"Failed to read plugin metadata: {e}")

    def install_plugin(self, category: str, name: str, files: Dict[str, str], metadata: Dict[str, Any]) -> bool:
        """
        Installs a plugin only after strict category/name/filename traversal guards
        and AST static verification of Python source files.
        """
        dest_dir = self._safe_plugin_dir(category, name)

        validated_files: Dict[str, str] = {}
        for filename, content in files.items():
            if not FILENAME_RE.match(filename) or ".." in filename or filename.startswith("."):
                raise ValueError(f"Unsafe plugin filename rejected: {filename}")
            _, ext = os.path.splitext(filename)
            if ext.lower() not in ALLOWED_EXTENSIONS:
                raise ValueError(f"Unsupported file extension '{ext}' for {filename}.")
            filepath = os.path.realpath(os.path.join(dest_dir, filename))
            if os.path.commonpath([dest_dir, filepath]) != dest_dir:
                raise ValueError(f"Path traversal rejected for {filename}.")
            if ext.lower() == ".py":
                validate_python_ast(content, filename=filename)
            validated_files[filepath] = content

        os.makedirs(dest_dir, exist_ok=True)
        with open(os.path.join(dest_dir, "metadata.json"), "w", encoding="utf-8") as f:
            json.dump(metadata, f, indent=2)

        for filepath, content in validated_files.items():
            with open(filepath, "w", encoding="utf-8") as f:
                f.write(content)

        self.reload_registry()
        logger.info(f"Installed validated plugin: {category}/{name}")
        return True

    def remove_plugin(self, category: str, name: str) -> bool:
        """Removes a plugin folder safely from filesystem."""
        dest_dir = self._safe_plugin_dir(category, name)
        if os.path.exists(dest_dir):
            import shutil
            shutil.rmtree(dest_dir)
            self.reload_registry()
            logger.info(f"Removed plugin: {category}/{name}")
            return True
        return False

    def list_plugins(self, category: str = None) -> List[Dict[str, Any]]:
        self.reload_registry()
        plugins = list(self.registry.values())
        if category:
            return [p for p in plugins if p["category"] == category]
        return plugins


# Global PluginManager instance
plugin_manager = PluginManager()
