import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { followsApi } from "@/lib/api-client";

export function ProfileFollow({
  targetId,
  username,
  page,
}: {
  targetId: string;
  username: string;
  page: number;
}) {
  const { session, isLoading, isRefetching, error, refetch } = useAuth();
  // Better Auth also marks anonymous background checks as pending because
  // their cached data is null. Remember a completed check across those updates.
  const [hasCheckedSession, setHasCheckedSession] = useState(!isLoading && !error);
  const [retryingSession, setRetryingSession] = useState(false);
  if (!isLoading && !error && !hasCheckedSession) setHasCheckedSession(true);
  if (!hasCheckedSession && (isLoading || retryingSession)) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Checking your session…
      </p>
    );
  }
  const sessionError = error && (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-muted-foreground">
        Could not check your session.
      </p>
      <Button
        variant="outline"
        disabled={retryingSession}
        onClick={() => {
          setRetryingSession(true);
          void refetch().finally(() => setRetryingSession(false));
        }}
      >
        Try again
      </Button>
    </div>
  );
  if (error && !hasCheckedSession) return sessionError;
  if (!session) {
    const returnPath = `/u/${encodeURIComponent(username)}?page=${page}`;
    return (
      <div className="space-y-2">
        <Link
          to="/login"
          search={{ redirect: returnPath }}
          className={buttonVariants({ variant: "outline" })}
        >
          Log in to follow
        </Link>
        {sessionError}
      </div>
    );
  }
  if (session.user.id === targetId) return null;
  return (
    <div className="space-y-2">
      <FollowButton
        key={`${session.user.id}:${targetId}`}
        viewerId={session.user.id}
        targetId={targetId}
        sessionChecking={isRefetching || retryingSession || !!error}
      />
      {sessionError}
    </div>
  );
}

function FollowButton({
  viewerId,
  targetId,
  sessionChecking,
}: {
  viewerId: string;
  targetId: string;
  sessionChecking: boolean;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["follow-status", viewerId, targetId] as const;
  const status = useQuery({
    queryKey,
    queryFn: ({ signal }) => followsApi.status(targetId, signal),
    staleTime: 0,
    refetchOnMount: "always",
  });
  const mutation = useMutation({
    mutationFn: (following: boolean) =>
      following ? followsApi.unfollow(targetId) : followsApi.follow(targetId),
    onMutate: () => queryClient.cancelQueries({ queryKey, exact: true }),
    onSuccess: async (result) => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData(queryKey, result);
    },
    onError: () => void queryClient.invalidateQueries({ queryKey }),
  });
  if (status.isPending && !status.data) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Checking follow status…
      </p>
    );
  }
  if (!status.data) {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-muted-foreground">Could not check follow status.</p>
        <Button variant="outline" onClick={() => void status.refetch()}>Try again</Button>
      </div>
    );
  }
  const isBusy = sessionChecking || mutation.isPending || status.isFetching;
  const isBlocked = isBusy || status.isError;
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        aria-disabled={isBlocked}
        aria-busy={isBusy}
        aria-pressed={status.data.following}
        onClick={() => {
          if (!isBlocked) {
            mutation.mutate(status.data.following);
          }
        }}
      >
        {mutation.isPending
          ? (status.data.following ? "Unfollowing…" : "Following…")
          : (status.data.following ? "Following" : "Follow")}
      </Button>
      {status.isError && (
        <div>
          <p className="text-sm text-muted-foreground" role="alert">
            Could not refresh follow status.
          </p>
          <Button variant="outline" onClick={() => void status.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {mutation.isPending && (
        <p className="text-sm text-muted-foreground" role="status">Updating follow status…</p>
      )}
      {mutation.isError && (
        <p className="text-sm text-muted-foreground" role="alert">
          Could not update follow status. Please try again.
        </p>
      )}
    </div>
  );
}
