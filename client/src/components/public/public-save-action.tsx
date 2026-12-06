import { useId, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { BookmarkPlus, Check } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { collectionsQueryOptions } from "@/hooks/queries";
import { useCreateBookmark } from "@/hooks/use-mutations";
import { ApiError } from "@/lib/api-client";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const UNSORTED = "__unsorted__";

type PublicSaveActionProps = { url: string; title: string };

export function PublicSaveAction(props: PublicSaveActionProps) {
  const { session, isLoading } = useAuth();
  const href = useLocation({ select: (location) => location.href });

  if (isLoading) {
    return (
      <Button variant="outline" size="sm" disabled>
        Checking sign-in…
      </Button>
    );
  }

  if (!session) {
    return (
      <Link
        to="/login"
        search={{ redirect: href }}
        className={buttonVariants({ variant: "outline", size: "sm" })}
        aria-label={`Sign in to save ${props.title}`}
      >
        <BookmarkPlus aria-hidden="true" /> Sign in to save
      </Link>
    );
  }

  return <SaveDialog key={session.user.id} userId={session.user.id} {...props} />;
}

function SaveDialog({ url, title, userId }: PublicSaveActionProps & { userId: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  function handleSaved() {
    setSaved(true);
    setOpen(false);
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => { if (!pending && !saved) setOpen(next); }}>
        <DialogTrigger
          render={
            <Button
              ref={trigger}
              variant="outline"
              size="sm"
              aria-disabled={saved || undefined}
              aria-label={`${saved ? "Saved" : "Save"} ${title}`}
            />
          }
        >
          {saved ? <Check aria-hidden="true" /> : <BookmarkPlus aria-hidden="true" />}
          {saved ? "Saved" : "Save"}
        </DialogTrigger>
        <DialogContent showCloseButton={!pending} finalFocus={trigger}>
          <DialogHeader>
            <DialogTitle>Save bookmark</DialogTitle>
            <DialogDescription>Choose where to save {title}.</DialogDescription>
          </DialogHeader>
          {open && (
            <SaveForm
              url={url}
              userId={userId}
              onPendingChange={setPending}
              onSaved={handleSaved}
              onCancel={() => setOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
      <span role="status" className="sr-only">
        {saved ? "Bookmark saved." : ""}
      </span>
    </>
  );
}

function SaveForm({
  url,
  userId,
  onPendingChange,
  onSaved,
  onCancel,
}: {
  url: string;
  userId: string;
  onPendingChange: (pending: boolean) => void;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const collections = useQuery({
    ...collectionsQueryOptions(),
    queryKey: ["collections", "public-save", userId],
  });
  const create = useCreateBookmark();
  const [collectionId, setCollectionId] = useState(UNSORTED);
  const [error, setError] = useState<"duplicate" | "failed" | null>(null);
  const submitting = useRef(false);
  const destinations = [
    { value: UNSORTED, label: "Unsorted (default)" },
    ...(collections.data ?? [])
      .filter((collection) => !collection.isSystem)
      .map((collection) => ({ value: collection.id, label: collection.name })),
  ];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || error === "duplicate") return;

    submitting.current = true;
    onPendingChange(true);
    setError(null);

    try {
      await create.mutateAsync(
        collectionId === UNSORTED ? { url } : { url, collectionIds: [collectionId] },
      );
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? "duplicate" : "failed");
    } finally {
      submitting.current = false;
      onPendingChange(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={create.isPending || error === "duplicate"} className="space-y-2">
        <Label htmlFor={id}>Collection</Label>
        <Select
          value={collectionId}
          onValueChange={(value) => setCollectionId(value ?? UNSORTED)}
          items={destinations}
          disabled={collections.isPending}
        >
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {destinations.map(({ value, label }) => (
              <SelectItem key={value} value={value}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {collections.isPending && (
          <p role="status" className="text-xs text-muted-foreground">Loading collections…</p>
        )}
        {collections.isError && (
          <div className="space-y-1">
            <p role="status" className="text-xs text-muted-foreground">
              Could not load collections. You can still save to Unsorted.
            </p>
            <Button type="button" variant="outline" size="sm" disabled={collections.isFetching} onClick={() => collections.refetch()}>
              Retry loading collections
            </Button>
          </div>
        )}
      </fieldset>
      {error && (
        <p role="alert" className={error === "duplicate" ? "text-sm" : "text-sm text-destructive"}>
          {error === "duplicate"
            ? "You already saved this link."
            : "Could not save this bookmark. Please try again."}
        </p>
      )}
      {create.isPending && (
        <p role="status" className="sr-only">Saving bookmark…</p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={create.isPending} onClick={onCancel}>
          {error === "duplicate" ? "Close" : "Cancel"}
        </Button>
        {error !== "duplicate" && (
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Saving…" : "Save bookmark"}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
}
