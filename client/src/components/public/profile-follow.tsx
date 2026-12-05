import { Link } from "@tanstack/react-router";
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
  if (isLoading || isRefetching) {
    return <p className="text-sm text-muted-foreground" role="status">Checking your session…</p>;
  }
  if (error) {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-muted-foreground">Could not check your session.</p>
        <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
      </div>
    );
  }
  if (!session) {
    const returnPath = `/u/${encodeURIComponent(username)}?page=${page}`;
    return (
      <Link
        to="/login"
        search={{ redirect: returnPath }}
        className={buttonVariants({ variant: "outline" })}
      >
        Log in to follow
      </Link>
    );
  }
  if (session.user.id === targetId) return null;
  return (
    <FollowButton
      key={`${session.user.id}:${targetId}`}
      viewerId={session.user.id}
      targetId={targetId}
    />
  );
}

function FollowButton({ viewerId, targetId }: { viewerId: string; targetId: string }) {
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
  if (status.isFetching) {
    return <p className="text-sm text-muted-foreground" role="status">Checking follow status…</p>;
  }
  if (status.isError || !status.data) {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-muted-foreground">Could not check follow status.</p>
        <Button variant="outline" onClick={() => void status.refetch()}>Try again</Button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        disabled={mutation.isPending}
        aria-pressed={status.data.following}
        onClick={() => mutation.mutate(status.data.following)}
      >
        {mutation.isPending
          ? (status.data.following ? "Unfollowing…" : "Following…")
          : (status.data.following ? "Following" : "Follow")}
      </Button>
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
