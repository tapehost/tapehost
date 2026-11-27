package publish

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// OperatorSigningClient signs publishing txs via Tapehost API (no private keys in workers).
type OperatorSigningClient interface {
	SignLegacy(ctx context.Context, req OperatorSignRequest) (signedTx string, signerAddress string, err error)
}

type OperatorBindIntent struct {
	TapeName         string `json:"tapeName"`
	Container        string `json:"container"`
	TokenID          string `json:"tokenId"`
	CpuIndex         uint64 `json:"cpuIndex"`
	Months           uint64 `json:"months"`
	DomainBinding    string `json:"domainBinding"`
	ExpectedValueWei string `json:"expectedValueWei"`
	Processor        string `json:"processor"`
	OperatorAddress  string `json:"operatorAddress"`
}

type OperatorSignRequest struct {
	QueueID          string
	DeploymentID     string
	ApplicationID    string
	OperatorWalletID string
	ChainID          int
	OperationType    string
	Transaction      map[string]any
	BindIntent       *OperatorBindIntent `json:"bindIntent,omitempty"`
}

type httpOperatorSigningClient struct {
	baseURL string
	token   string
	client  *http.Client
}

func NewHTTPOperatorSigningClient(baseURL, bearerToken string) OperatorSigningClient {
	return &httpOperatorSigningClient{
		baseURL: strings.TrimRight(strings.TrimSpace(baseURL), "/"),
		token:   strings.TrimSpace(bearerToken),
		client:  &http.Client{Timeout: 120 * time.Second},
	}
}

func (c *httpOperatorSigningClient) SignLegacy(ctx context.Context, in OperatorSignRequest) (string, string, error) {
	payload := map[string]any{
		"queueId":          in.QueueID,
		"deploymentId":     in.DeploymentID,
		"applicationId":    in.ApplicationID,
		"operatorWalletId": in.OperatorWalletID,
		"chainId":          in.ChainID,
		"operationType":    in.OperationType,
		"transaction":      in.Transaction,
	}
	if in.BindIntent != nil {
		payload["bindIntent"] = in.BindIntent
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return "", "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/internal/operator-signing/sign", bytes.NewReader(body))
	if err != nil {
		return "", "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.token)
	res, err := c.client.Do(req)
	if err != nil {
		return "", "", err
	}
	defer res.Body.Close()
	raw, _ := io.ReadAll(res.Body)
	if res.StatusCode/100 != 2 {
		return "", "", fmt.Errorf("operator signing HTTP %d: %s", res.StatusCode, strings.TrimSpace(string(raw)))
	}
	var out struct {
		SignedTransaction string `json:"signedTransaction"`
		SignerAddress     string `json:"signerAddress"`
		Error             string `json:"error"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", "", err
	}
	if out.SignedTransaction == "" {
		if out.Error != "" {
			return "", "", fmt.Errorf("%w: %s", ErrOperatorSigningFailed, out.Error)
		}
		return "", "", ErrOperatorSigningFailed
	}
	return out.SignedTransaction, out.SignerAddress, nil
}