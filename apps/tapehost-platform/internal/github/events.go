package github

import "encoding/json"

// PushEvent is the subset of GitHub push webhook payloads we handle.
type PushEvent struct {
	Ref        string `json:"ref"`
	After      string `json:"after"`
	Deleted    bool   `json:"deleted"`
	Repository struct {
		ID            int64  `json:"id"`
		Name          string `json:"name"`
		FullName      string `json:"full_name"`
		DefaultBranch string `json:"default_branch"`
		Owner         struct {
			Login string `json:"login"`
		} `json:"owner"`
	} `json:"repository"`
}

func ParsePushEvent(body []byte) (PushEvent, error) {
	var e PushEvent
	err := json.Unmarshal(body, &e)
	return e, err
}

// BranchName extracts the branch from refs/heads/main style ref.
func BranchName(ref string) string {
	const prefix = "refs/heads/"
	if len(ref) > len(prefix) && ref[:len(prefix)] == prefix {
		return ref[len(prefix):]
	}
	return ""
}

type InstallationEvent struct {
	Action       string `json:"action"`
	Installation struct {
		ID      int64 `json:"id"`
		Suspended bool  `json:"suspended"`
		Account struct {
			Login string `json:"login"`
			Type  string `json:"type"`
		} `json:"account"`
	} `json:"installation"`
}

func ParseInstallationEvent(body []byte) (InstallationEvent, error) {
	var e InstallationEvent
	err := json.Unmarshal(body, &e)
	return e, err
}

type InstallationRepositoriesEvent struct {
	Action              string `json:"action"`
	Installation        struct {
		ID int64 `json:"id"`
	} `json:"installation"`
	RepositoriesAdded   []struct {
		ID   int64  `json:"id"`
		Name string `json:"name"`
	} `json:"repositories_added"`
	RepositoriesRemoved []struct {
		ID int64 `json:"id"`
	} `json:"repositories_removed"`
}

func ParseInstallationRepositoriesEvent(body []byte) (InstallationRepositoriesEvent, error) {
	var e InstallationRepositoriesEvent
	err := json.Unmarshal(body, &e)
	return e, err
}