package storage

import (
	"context"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

// RedisImpl implements RedisCache interface
type RedisImpl struct {
	client *redis.Client
}

// NewRedisCache creates a new Redis cache connection
func NewRedisCache(ctx context.Context, redisURL string) (*RedisImpl, error) {
	opts, err := redis.ParseURL(redisURL)
	if err != nil {
		return nil, fmt.Errorf("invalid redis URL: %w", err)
	}

	client := redis.NewClient(opts)

	// Test connectivity with PING
	status := client.Ping(ctx)
	if status.Err() != nil {
		return nil, fmt.Errorf("failed to connect to Redis: %w", status.Err())
	}

	return &RedisImpl{client: client}, nil
}

// Get retrieves a value from cache
func (r *RedisImpl) Get(ctx context.Context, key string) (string, error) {
	val, err := r.client.Get(ctx, key).Result()
	if err != nil {
		if err == redis.Nil {
			return "", nil // Key not found, not an error
		}
		return "", fmt.Errorf("failed to get key from redis: %w", err)
	}
	return val, nil
}

// Set stores a value in cache with TTL
func (r *RedisImpl) Set(ctx context.Context, key string, value string, ttl time.Duration) error {
	err := r.client.Set(ctx, key, value, ttl).Err()
	if err != nil {
		return fmt.Errorf("failed to set key in redis: %w", err)
	}
	return nil
}

// Delete removes a key from cache
func (r *RedisImpl) Delete(ctx context.Context, key string) error {
	err := r.client.Del(ctx, key).Err()
	if err != nil {
		return fmt.Errorf("failed to delete key from redis: %w", err)
	}
	return nil
}

// FlushAll clears all cache (testing/reset only)
func (r *RedisImpl) FlushAll(ctx context.Context) error {
	err := r.client.FlushAll(ctx).Err()
	if err != nil {
		return fmt.Errorf("failed to flush redis: %w", err)
	}
	return nil
}

// Close closes the Redis connection
func (r *RedisImpl) Close() error {
	return r.client.Close()
}
