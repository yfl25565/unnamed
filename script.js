const button = document.getElementById("count");
let count = Number(localStorage.getItem("count")) || 0;
button.textContent = count;

button.addEventListener("click", () => {
  count += 1;
  button.textContent = count;
  localStorage.setItem("count", count);
});
