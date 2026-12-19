package app

import (
	"os"
	"path/filepath"
)

const dataFolderName = "playtime"

func ResolveSyncRoot(override string) (string, error) {
	if override != "" {
		return override, nil
	}
	docs, err := documentsDir()
	if err != nil {
		home, herr := os.UserHomeDir()
		if herr != nil {
			return "", err
		}
		docs = filepath.Join(home, "Documents")
	}
	return filepath.Join(docs, dataFolderName), nil
}

func EnsureSyncLayout(root string) error {
	for _, sub := range []string{"events", "covers"} {
		if err := os.MkdirAll(filepath.Join(root, sub), 0o755); err != nil {
			return err
		}
	}
	return nil
}
