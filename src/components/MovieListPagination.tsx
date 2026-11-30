import IconButton from "@mui/material/IconButton";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";

type MovieListPaginationProps = {
  page: number;
  hasNext: boolean;
  disabled: boolean;
  onPrevious: () => void;
  onNext: () => void;
};

export function MovieListPagination({
  page, hasNext, disabled, onPrevious, onNext,
}: MovieListPaginationProps) {
  if (page === 1 && !hasNext) return null;

  return (
    <nav className="browse-pagination" aria-label="Movie list pages">
      <IconButton aria-label="Previous page" disabled={disabled || page === 1} onClick={onPrevious}>
        <ChevronLeftIcon />
      </IconButton>
      <span aria-live="polite">Page {page}</span>
      <IconButton aria-label="Next page" disabled={disabled || !hasNext} onClick={onNext}>
        <ChevronRightIcon />
      </IconButton>
    </nav>
  );
}
